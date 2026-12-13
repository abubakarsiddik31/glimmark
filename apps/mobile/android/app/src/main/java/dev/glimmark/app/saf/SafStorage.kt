package dev.glimmark.app.saf

import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.database.ContentObserver
import android.database.Cursor
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import android.provider.OpenableColumns
import java.io.ByteArrayOutputStream
import java.io.FileNotFoundException
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** A failure with a code the web side understands (see `SafErrorCode` in saf/errors.ts). */
class SafException(val code: String, message: String, cause: Throwable? = null) :
    Exception(message, cause)

/** One file in a folder, as the document provider lists it. */
data class SafFileInfo(
    val id: String,
    val name: String,
    /** Bytes, or -1 when the provider does not say. */
    val size: Long,
    /** Milliseconds since the epoch, or 0 when unknown. */
    val lastModified: Long,
)

/** What the system file picker or another app handed us. */
data class OpenableInfo(val uri: Uri, val name: String, val size: Long, val mimeType: String?)

/**
 * Reads and writes the folder the reader picked, through the Storage Access Framework.
 *
 * It talks to the provider with [DocumentsContract] and one query per folder instead of
 * `DocumentFile`, which asks the provider again for every property of every file. The folder may
 * live in the Google Drive app, which is the awkward case this class is written around:
 *
 *  - Listing can be slow and can arrive in parts: the provider says it is still loading in the
 *    cursor's extras and notifies the URI when more rows are ready, so we wait for that.
 *  - A name is not unique in Drive. When a name appears twice we use the newest file, and a write
 *    always looks for the name first, so it replaces a file rather than adding a second one.
 *  - Virtual files (Google Docs and the like) have no bytes to read and are left out.
 *  - Cloud-only files download when they are opened, so a read can be slow or fail offline.
 *  - Providers may refuse the "wt" (truncate) write mode; we then replace the file instead.
 *
 * Every device writes only its own `<fingerprint>.<deviceId>.glimmark.json` files (decided by the
 * web side), so Drive never sees two devices writing one file and never makes a conflicted copy.
 */
class SafStorage(context: Context) {
    private val resolver: ContentResolver = context.applicationContext.contentResolver

    /** One writer at a time, so two writes of one name cannot both decide to create it. */
    private val writeLock = Any()

    // --- Permissions -----------------------------------------------------------------------

    /** Keeps access to [treeUri] across restarts. Throws if the provider did not grant write access. */
    fun keepAccess(treeUri: Uri, grantedFlags: Int) {
        val wanted = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
        if ((grantedFlags and wanted) != wanted) {
            throw SafException(
                "PERMISSION_DENIED",
                "That folder can only be read. Choose a folder you are allowed to change.",
            )
        }
        try {
            resolver.takePersistableUriPermission(treeUri, wanted)
        } catch (e: SecurityException) {
            throw SafException("PERMISSION_DENIED", "Android did not allow keeping access to that folder.", e)
        }
    }

    /** True while Android still holds read and write access for the tree. */
    fun hasAccess(treeUri: Uri): Boolean =
        resolver.persistedUriPermissions.any {
            it.uri == treeUri && it.isReadPermission && it.isWritePermission
        }

    /** Gives access back. Quietly does nothing if it was not held. */
    fun releaseAccess(treeUri: Uri) {
        try {
            resolver.releasePersistableUriPermission(
                treeUri,
                Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION,
            )
        } catch (ignored: SecurityException) {
            // Not held, so there is nothing to give back.
        }
    }

    // --- Folder ----------------------------------------------------------------------------

    /** Name of the folder itself, or null if the provider does not say. */
    fun folderName(treeUri: Uri): String? =
        displayName(DocumentsContract.buildDocumentUriUsingTree(treeUri, treeDocumentId(treeUri)))

    /**
     * The files (not folders, not virtual files) in the folder. If the provider is still loading
     * when time runs out, the files known so far are returned: fine for reading, since the next
     * sync picks up the rest.
     */
    fun list(treeUri: Uri): List<SafFileInfo> =
        queryChildren(treeUri, requireComplete = false)

    /** The document for a file in the folder, by id or by name. Null when no file has that name. */
    fun documentUri(treeUri: Uri, id: String?, name: String?): Uri? = when {
        id != null -> DocumentsContract.buildDocumentUriUsingTree(treeUri, id)
        name != null -> findByName(treeUri, name)?.let {
            DocumentsContract.buildDocumentUriUsingTree(treeUri, it.id)
        }
        else -> throw SafException("INVALID_NAME", "A file id or name is needed.")
    }

    fun read(treeUri: Uri, id: String?, name: String?): String? {
        val document = documentUri(treeUri, id, name) ?: return null
        return try {
            val stream = resolver.openInputStream(document)
                ?: throw SafException("UNAVAILABLE", "The folder's provider could not open the file.")
            stream.use { readText(it) }
        } catch (ignored: FileNotFoundException) {
            // Gone, or a cloud-only file the provider cannot fetch right now. Either way the sync
            // treats it as "not there yet" and looks again next time.
            null
        } catch (ignored: IllegalArgumentException) {
            null
        } catch (e: SecurityException) {
            throw permissionLost(e)
        } catch (e: IOException) {
            throw SafException("IO", "The file could not be read: ${e.message}", e)
        }
    }

    /** Creates the file, or replaces its whole content. Returns the document id. */
    fun write(treeUri: Uri, name: String, content: String): String {
        validateName(name)
        val bytes = content.toByteArray(Charsets.UTF_8)
        return synchronized(writeLock) {
            // The listing must be complete: a missed file would be created a second time under the
            // same name, and Drive would keep both.
            val existing = findByName(treeUri, name, requireComplete = true)
            val target = existing?.let { DocumentsContract.buildDocumentUriUsingTree(treeUri, it.id) }
                ?: createFile(treeUri, name)
            try {
                writeAll(target, bytes)
                DocumentsContract.getDocumentId(target)
            } catch (unsupported: ModeNotSupported) {
                // The provider cannot truncate. Replace the file instead of leaving old bytes
                // at the end of a shorter one.
                val replacement = replaceFile(treeUri, target, name)
                try {
                    writeAll(replacement, bytes, mode = "w")
                } catch (again: ModeNotSupported) {
                    throw SafException("IO", "The folder's provider cannot write files.", again)
                }
                DocumentsContract.getDocumentId(replacement)
            }
        }
    }

    /**
     * Where a large file in the folder (a copy of a PDF) is written piece by piece: the existing
     * file with that name, or a new one. The caller writes through [openOutput] and, if it gives up,
     * removes the document with [deleteDocument].
     */
    fun beginWrite(treeUri: Uri, name: String, mimeType: String): Uri {
        validateName(name)
        return synchronized(writeLock) {
            val existing = findByName(treeUri, name, requireComplete = true)
            existing?.let { DocumentsContract.buildDocumentUriUsingTree(treeUri, it.id) }
                ?: createFile(treeUri, name, mimeType)
        }
    }

    /** Deletes every file with this name in the folder. Returns how many were deleted. */
    fun delete(treeUri: Uri, name: String): Int {
        validateName(name)
        return synchronized(writeLock) {
            var deleted = 0
            for (file in queryChildren(treeUri, requireComplete = true).filter { it.name == name }) {
                try {
                    if (DocumentsContract.deleteDocument(
                            resolver,
                            DocumentsContract.buildDocumentUriUsingTree(treeUri, file.id),
                        )
                    ) {
                        deleted++
                    }
                } catch (e: SecurityException) {
                    throw permissionLost(e)
                } catch (ignored: FileNotFoundException) {
                    // Already gone.
                }
            }
            deleted
        }
    }

    // --- Files from the picker or another app ---------------------------------------------------

    fun describe(uri: Uri): OpenableInfo {
        var name: String? = null
        var size = -1L
        try {
            resolver.query(
                uri,
                arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE),
                null,
                null,
                null,
            )?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val nameAt = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    val sizeAt = cursor.getColumnIndex(OpenableColumns.SIZE)
                    if (nameAt >= 0 && !cursor.isNull(nameAt)) name = cursor.getString(nameAt)
                    if (sizeAt >= 0 && !cursor.isNull(sizeAt)) size = cursor.getLong(sizeAt)
                }
            }
        } catch (ignored: Exception) {
            // Some senders do not support queries; the name then comes from the URI.
        }
        val mime = try {
            resolver.getType(uri)
        } catch (ignored: Exception) {
            null
        }
        return OpenableInfo(uri, name ?: uri.lastPathSegment ?: "Document", size, mime)
    }

    /**
     * An output stream for a new document the reader just chose in the system "save" dialog (or for
     * a private file). Prefers truncating mode, and falls back for providers that refuse it.
     */
    fun openOutput(uri: Uri): OutputStream {
        for (mode in arrayOf("wt", "w")) {
            try {
                return resolver.openOutputStream(uri, mode)
                    ?: throw SafException("UNAVAILABLE", "The file could not be opened for writing.")
            } catch (ignored: IllegalArgumentException) {
                // This provider does not know that mode; try the next.
            } catch (ignored: UnsupportedOperationException) {
                // Likewise.
            } catch (e: FileNotFoundException) {
                throw SafException("IO", "The file could not be opened for writing: ${e.message}", e)
            } catch (e: SecurityException) {
                throw permissionLost(e)
            }
        }
        throw SafException("IO", "The provider cannot write that file.")
    }

    /** Removes a document we created and no longer want (a save that failed half way). */
    fun deleteDocument(uri: Uri) {
        try {
            DocumentsContract.deleteDocument(resolver, uri)
        } catch (ignored: Exception) {
            // Best effort: an empty file is harmless.
        }
    }

    /**
     * Calls [callback] when the provider says something in the folder changed (another device's
     * file arriving through Drive, for instance). Not every provider says so, and some say it
     * after a plain listing, so the web side filters what it gets. Pass the result to [unwatch].
     */
    fun watch(treeUri: Uri, callback: () -> Unit): ContentObserver {
        val observer = object : ContentObserver(Handler(Looper.getMainLooper())) {
            override fun onChange(selfChange: Boolean) {
                callback()
            }
        }
        val children = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, treeDocumentId(treeUri))
        resolver.registerContentObserver(children, true, observer)
        return observer
    }

    fun unwatch(observer: ContentObserver) {
        resolver.unregisterContentObserver(observer)
    }

    fun openStream(uri: Uri): InputStream =
        try {
            resolver.openInputStream(uri)
                ?: throw SafException("UNAVAILABLE", "The file could not be opened.")
        } catch (e: FileNotFoundException) {
            throw SafException("NOT_FOUND", "The file is no longer there.", e)
        } catch (e: SecurityException) {
            throw permissionLost(e)
        }

    // --- Internals -------------------------------------------------------------------------

    private class ModeNotSupported(cause: Throwable) : Exception(cause)

    private fun treeDocumentId(treeUri: Uri): String =
        try {
            DocumentsContract.getTreeDocumentId(treeUri)
        } catch (e: IllegalArgumentException) {
            throw SafException("NOT_FOUND", "That is not a folder Glimmark can use.", e)
        }

    private fun findByName(treeUri: Uri, name: String, requireComplete: Boolean = false): SafFileInfo? =
        queryChildren(treeUri, requireComplete).filter { it.name == name }.maxByOrNull { it.lastModified }

    /**
     * One query for every child of the tree's root. Waits for a provider that is still loading and
     * says so in the cursor extras (Drive does this on a cold folder). With [requireComplete] a
     * listing that is still partial at the deadline is an error instead of a short answer.
     */
    private fun queryChildren(treeUri: Uri, requireComplete: Boolean): List<SafFileInfo> {
        val childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, treeDocumentId(treeUri))
        val deadline = SystemClock.elapsedRealtime() + LISTING_TIMEOUT_MS
        while (true) {
            val changed = CountDownLatch(1)
            val observer = object : ContentObserver(Handler(Looper.getMainLooper())) {
                override fun onChange(selfChange: Boolean) {
                    changed.countDown()
                }
            }
            // Registered before the query, so a notification between the two is not missed.
            resolver.registerContentObserver(childrenUri, false, observer)
            try {
                val (rows, loading) = queryOnce(childrenUri)
                if (!loading) return rows
                val remaining = deadline - SystemClock.elapsedRealtime()
                if (remaining <= 0) {
                    if (requireComplete) {
                        throw SafException("UNAVAILABLE", "The folder is still loading. Try again in a moment.")
                    }
                    return rows
                }
                changed.await(remaining, TimeUnit.MILLISECONDS)
            } finally {
                resolver.unregisterContentObserver(observer)
            }
        }
    }

    private fun queryOnce(childrenUri: Uri): Pair<List<SafFileInfo>, Boolean> {
        var cursor: Cursor? = null
        try {
            cursor = resolver.query(childrenUri, LIST_COLUMNS, null, null, null)
        } catch (e: SecurityException) {
            throw permissionLost(e)
        } catch (e: IllegalArgumentException) {
            throw SafException("NOT_FOUND", "The folder is no longer there.", e)
        } catch (e: UnsupportedOperationException) {
            throw SafException("UNAVAILABLE", "The folder cannot be listed.", e)
        }
        if (cursor == null) {
            throw SafException("UNAVAILABLE", "The folder's provider did not answer.")
        }
        return cursor.use { rows -> readRows(rows) }
    }

    private fun readRows(rows: Cursor): Pair<List<SafFileInfo>, Boolean> {
        val extras = rows.extras
        val error = extras?.getString(DocumentsContract.EXTRA_ERROR)
        if (error != null) throw SafException("IO", error)
        val loading = extras?.getBoolean(DocumentsContract.EXTRA_LOADING, false) == true
        val idAt = rows.getColumnIndex(Document.COLUMN_DOCUMENT_ID)
        val nameAt = rows.getColumnIndex(Document.COLUMN_DISPLAY_NAME)
        val mimeAt = rows.getColumnIndex(Document.COLUMN_MIME_TYPE)
        val sizeAt = rows.getColumnIndex(Document.COLUMN_SIZE)
        val modifiedAt = rows.getColumnIndex(Document.COLUMN_LAST_MODIFIED)
        val flagsAt = rows.getColumnIndex(Document.COLUMN_FLAGS)
        val files = ArrayList<SafFileInfo>()
        while (rows.moveToNext()) {
            if (idAt < 0 || nameAt < 0 || rows.isNull(idAt) || rows.isNull(nameAt)) continue
            val mime = if (mimeAt >= 0 && !rows.isNull(mimeAt)) rows.getString(mimeAt) else ""
            val flags = if (flagsAt >= 0 && !rows.isNull(flagsAt)) rows.getInt(flagsAt) else 0
            if (mime == Document.MIME_TYPE_DIR || isVirtual(flags)) continue
            files.add(
                SafFileInfo(
                    id = rows.getString(idAt),
                    name = rows.getString(nameAt),
                    size = if (sizeAt >= 0 && !rows.isNull(sizeAt)) rows.getLong(sizeAt) else -1L,
                    lastModified =
                        if (modifiedAt >= 0 && !rows.isNull(modifiedAt)) rows.getLong(modifiedAt) else 0L,
                ),
            )
        }
        return Pair(files, loading)
    }

    private fun isVirtual(flags: Int): Boolean =
        (flags and Document.FLAG_VIRTUAL_DOCUMENT) != 0

    private fun createFile(treeUri: Uri, name: String, mimeType: String = JSON_MIME): Uri {
        val parent = DocumentsContract.buildDocumentUriUsingTree(treeUri, treeDocumentId(treeUri))
        var created: Uri? = null
        try {
            created = DocumentsContract.createDocument(resolver, parent, mimeType, name)
        } catch (e: SecurityException) {
            throw permissionLost(e)
        } catch (e: FileNotFoundException) {
            throw SafException("NOT_FOUND", "The folder is no longer there.", e)
        }
        if (created == null) {
            throw SafException("IO", "The folder's provider did not create the file.")
        }
        return ensureName(created, name)
    }

    /**
     * A provider may change the name it was given (an extra extension, or " (1)" when it thinks the
     * name is taken). We find files by name, so a changed name would make every write a new file.
     */
    private fun ensureName(created: Uri, name: String): Uri {
        val actual = displayName(created) ?: return created
        if (actual == name) return created
        val renamed = try {
            DocumentsContract.renameDocument(resolver, created, name)
        } catch (ignored: Exception) {
            null
        }
        if (renamed != null && displayName(renamed) == name) return renamed
        try {
            DocumentsContract.deleteDocument(resolver, renamed ?: created)
        } catch (ignored: Exception) {
            // Best effort: the file is empty and harmless.
        }
        throw SafException("IO", "The folder's provider renamed the file, so Glimmark cannot track it.")
    }

    private fun replaceFile(treeUri: Uri, old: Uri, name: String): Uri {
        try {
            DocumentsContract.deleteDocument(resolver, old)
        } catch (e: Exception) {
            throw SafException("IO", "The old file could not be replaced: ${e.message}", e)
        }
        return createFile(treeUri, name)
    }

    /** Writes all bytes and closes the stream. Close errors count: Drive uploads on close. */
    private fun writeAll(target: Uri, bytes: ByteArray, mode: String = "wt") {
        var stream: OutputStream? = null
        try {
            stream = resolver.openOutputStream(target, mode)
        } catch (e: IllegalArgumentException) {
            throw ModeNotSupported(e)
        } catch (e: UnsupportedOperationException) {
            throw ModeNotSupported(e)
        } catch (e: SecurityException) {
            throw permissionLost(e)
        } catch (e: FileNotFoundException) {
            throw SafException("IO", "The file could not be opened for writing: ${e.message}", e)
        }
        if (stream == null) {
            throw SafException("UNAVAILABLE", "The folder's provider could not open the file for writing.")
        }
        try {
            stream.use {
                it.write(bytes)
                it.flush()
            }
        } catch (e: IOException) {
            throw SafException("IO", "The file could not be written: ${e.message}", e)
        }
    }

    private fun readText(stream: InputStream): String {
        val out = ByteArrayOutputStream()
        val buffer = ByteArray(16 * 1024)
        while (true) {
            val n = stream.read(buffer)
            if (n < 0) break
            out.write(buffer, 0, n)
            if (out.size() > MAX_TEXT_BYTES) {
                throw SafException("IO", "The file is larger than a Glimmark file can be.")
            }
        }
        return out.toString(Charsets.UTF_8.name())
    }

    private fun displayName(uri: Uri): String? =
        try {
            resolver.query(uri, arrayOf(Document.COLUMN_DISPLAY_NAME), null, null, null)?.use {
                if (it.moveToFirst() && !it.isNull(0)) it.getString(0) else null
            }
        } catch (ignored: Exception) {
            null
        }

    private fun validateName(name: String) {
        if (name.isEmpty() || name.length > 200 || name.startsWith(".") ||
            name.any { it == '/' || it == '\\' || it.code < 32 }
        ) {
            throw SafException("INVALID_NAME", "\"$name\" is not a valid file name.")
        }
    }

    private fun permissionLost(cause: SecurityException) =
        SafException("PERMISSION_DENIED", "Glimmark no longer has access to that folder.", cause)

    companion object {
        private const val JSON_MIME = "application/json"
        private const val LISTING_TIMEOUT_MS = 20_000L
        private const val MAX_TEXT_BYTES = 32 * 1024 * 1024
        private val LIST_COLUMNS = arrayOf(
            Document.COLUMN_DOCUMENT_ID,
            Document.COLUMN_DISPLAY_NAME,
            Document.COLUMN_MIME_TYPE,
            Document.COLUMN_SIZE,
            Document.COLUMN_LAST_MODIFIED,
            Document.COLUMN_FLAGS,
        )
    }
}
