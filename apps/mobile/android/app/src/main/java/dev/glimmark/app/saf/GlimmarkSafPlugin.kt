package dev.glimmark.app.saf

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.database.ContentObserver
import android.net.Uri
import android.os.Build
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.DocumentsContract
import android.util.Base64
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * What the web app needs from Android that a WebView cannot do: pick a folder and keep access to
 * it, read and write files in it through the Storage Access Framework (so a Google Drive folder
 * works), pick PDFs, and receive PDFs that other apps open with Glimmark. The TypeScript side of
 * this contract is `GlimmarkSafPlugin` in `src/saf/api.ts`; keep the two in step.
 *
 * Capacitor runs plugin methods on one shared thread. Folder access can be slow (a Drive folder
 * may take seconds to list), so the work moves to this plugin's own small pool and the call is
 * answered from there; one slow folder then never holds up other plugin calls.
 */
@CapacitorPlugin(name = "GlimmarkSaf")
class GlimmarkSafPlugin : Plugin() {
    private lateinit var storage: SafStorage

    private val workers: ExecutorService = Executors.newFixedThreadPool(3) { task ->
        Thread(task, "glimmark-saf").apply { isDaemon = true }
    }

    /** Files being read in pieces, by handle. */
    private val streams = ConcurrentHashMap<String, InputStream>()

    /** What a file the web side is writing piece by piece becomes once it is complete. */
    private class Output(
        val stream: OutputStream,
        /** The document made in the save dialog, or null for a print job. */
        val document: Uri?,
        /** The private file a print job is written to, or null for a save. */
        val printFile: File?,
        val title: String,
    )

    /** Files being written in pieces, by handle. */
    private val outputs = ConcurrentHashMap<String, Output>()

    private var watcher: ContentObserver? = null

    override fun load() {
        storage = SafStorage(context)
    }

    // --- The sync folder ----------------------------------------------------------------------

    @PluginMethod
    fun pickDirectory(call: PluginCall) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
            addFlags(
                Intent.FLAG_GRANT_READ_URI_PERMISSION or
                    Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
                    Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION or
                    Intent.FLAG_GRANT_PREFIX_URI_PERMISSION,
            )
            val initial = call.getString("initialUri")
            if (initial != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                putExtra(DocumentsContract.EXTRA_INITIAL_URI, Uri.parse(initial))
            }
        }
        startActivityForResult(call, intent, "pickDirectoryResult")
    }

    @ActivityCallback
    private fun pickDirectoryResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val data = result.data
        val tree = data?.data
        if (result.resultCode != Activity.RESULT_OK || data == null || tree == null) {
            call.resolve(JSObject()) // Cancelled: no uri.
            return
        }
        answer(call) {
            storage.keepAccess(tree, data.flags)
            val name = storage.folderName(tree)
            call.resolve(
                JSObject().apply {
                    put("uri", tree.toString())
                    if (name != null) put("name", name)
                },
            )
        }
    }

    @PluginMethod
    fun checkPermission(call: PluginCall) = answer(call) {
        call.resolve(JSObject().put("granted", storage.hasAccess(uriParam(call))))
    }

    @PluginMethod
    fun releasePermission(call: PluginCall) = answer(call) {
        storage.releaseAccess(uriParam(call))
        call.resolve()
    }

    @PluginMethod
    fun listFiles(call: PluginCall) = answer(call) {
        val files = JSArray()
        for (file in storage.list(uriParam(call))) {
            files.put(
                JSObject().apply {
                    put("id", file.id)
                    put("name", file.name)
                    put("size", file.size)
                    put("lastModified", file.lastModified)
                },
            )
        }
        call.resolve(JSObject().put("files", files))
    }

    @PluginMethod
    fun readFile(call: PluginCall) = answer(call) {
        val text = storage.read(uriParam(call), call.getString("id"), call.getString("name"))
        call.resolve(
            JSObject().apply {
                put("exists", text != null)
                if (text != null) put("content", text)
            },
        )
    }

    @PluginMethod
    fun writeFile(call: PluginCall) = answer(call) {
        val name = call.getString("name") ?: throw SafException("INVALID_NAME", "A file name is needed.")
        val content = call.getString("content") ?: throw SafException("IO", "No content to write.")
        call.resolve(JSObject().put("id", storage.write(uriParam(call), name, content)))
    }

    /**
     * Opens a file in the folder (a copy of a PDF) to be read in pieces with `readStream`. Resolves
     * without a `handle` when there is no such file, or the provider cannot fetch it right now.
     */
    @PluginMethod
    fun openFolderStream(call: PluginCall) = answer(call) {
        if (streams.size >= MAX_OPEN_STREAMS) {
            throw SafException("UNAVAILABLE", "Too many files are being read at once.")
        }
        val document = storage.documentUri(uriParam(call), call.getString("id"), call.getString("name"))
        val stream = document?.let {
            try {
                storage.openStream(it)
            } catch (e: SafException) {
                if (e.code == "NOT_FOUND") null else throw e
            }
        }
        if (document == null || stream == null) {
            call.resolve(JSObject().put("size", -1))
            return@answer
        }
        val handle = UUID.randomUUID().toString()
        streams[handle] = stream
        call.resolve(
            JSObject().apply {
                put("handle", handle)
                put("size", storage.describe(document).size)
            },
        )
    }

    /**
     * Starts writing a file in the folder (a copy of a PDF) piece by piece: `writeOutput` for each
     * piece, then `finishOutput`, or `abortOutput` to give up and remove it.
     */
    @PluginMethod
    fun beginFolderWrite(call: PluginCall) = answer(call) {
        val name = call.getString("name") ?: throw SafException("INVALID_NAME", "A file name is needed.")
        val type = call.getString("mimeType") ?: "application/octet-stream"
        val document = storage.beginWrite(uriParam(call), name, type)
        val handle = UUID.randomUUID().toString()
        outputs[handle] = Output(storage.openOutput(document), document, null, "")
        call.resolve(JSObject().put("handle", handle))
    }

    /** Deletes a file in the folder by name (only ever a PDF copy nobody lists any more). */
    @PluginMethod
    fun deleteFolderFile(call: PluginCall) = answer(call) {
        val name = call.getString("name") ?: throw SafException("INVALID_NAME", "A file name is needed.")
        if (!PDF_COPY.matches(name)) {
            throw SafException("INVALID_NAME", "Only Glimmark's own PDF copies can be deleted.")
        }
        storage.delete(uriParam(call), name)
        call.resolve()
    }

    // --- PDFs ---------------------------------------------------------------------------------

    @PluginMethod
    fun pickPdfs(call: PluginCall) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = PDF_MIME
            putExtra(Intent.EXTRA_MIME_TYPES, arrayOf(PDF_MIME))
            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        startActivityForResult(call, intent, "pickPdfsResult")
    }

    @ActivityCallback
    private fun pickPdfsResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val data = result.data
        if (result.resultCode != Activity.RESULT_OK || data == null) {
            call.resolve(JSObject().put("files", JSArray()))
            return
        }
        val uris = LinkedHashSet<Uri>()
        data.data?.let { uris.add(it) }
        val clip = data.clipData
        if (clip != null) {
            for (i in 0 until clip.itemCount) clip.getItemAt(i).uri?.let { uris.add(it) }
        }
        answer(call) { call.resolve(JSObject().put("files", describeAll(uris, PDF_MIME))) }
    }

    /** Reading a file in pieces: for files the WebView cannot fetch itself. */
    @PluginMethod
    fun openStream(call: PluginCall) = answer(call) {
        if (streams.size >= MAX_OPEN_STREAMS) {
            throw SafException("UNAVAILABLE", "Too many files are being read at once.")
        }
        val uri = uriParam(call)
        val size = storage.describe(uri).size
        val handle = UUID.randomUUID().toString()
        streams[handle] = storage.openStream(uri)
        call.resolve(
            JSObject().apply {
                put("handle", handle)
                put("size", size)
            },
        )
    }

    @PluginMethod
    fun readStream(call: PluginCall) = answer(call) {
        val handle = call.getString("handle")
            ?: throw SafException("NOT_FOUND", "That file is not open any more.")
        val stream = streams[handle]
            ?: throw SafException("NOT_FOUND", "That file is not open any more.")
        val length = (call.getInt("length") ?: DEFAULT_CHUNK).coerceIn(1, MAX_CHUNK)
        val buffer = ByteArray(length)
        var filled = 0
        var eof = false
        try {
            while (filled < length) {
                val n = stream.read(buffer, filled, length - filled)
                if (n < 0) {
                    eof = true
                    break
                }
                filled += n
            }
        } catch (e: IOException) {
            closeQuietly(handle)
            throw SafException("IO", "The file could not be read: ${e.message}", e)
        }
        if (eof) closeQuietly(handle)
        call.resolve(
            JSObject().apply {
                put("data", Base64.encodeToString(buffer, 0, filled, Base64.NO_WRAP))
                put("eof", eof)
            },
        )
    }

    @PluginMethod
    fun closeStream(call: PluginCall) {
        call.getString("handle")?.let { closeQuietly(it) }
        call.resolve()
    }

    private fun closeQuietly(handle: String) {
        try {
            streams.remove(handle)?.close()
        } catch (ignored: IOException) {
            // Closing a stream we are done with: nothing to do if it fails.
        }
    }

    // --- Saving and printing --------------------------------------------------------------------

    /**
     * Opens the system "save as" dialog. Resolves with a `handle` to write the bytes to (piece by
     * piece, so a large PDF is never one bridge message), or with nothing if they cancel.
     */
    @PluginMethod
    fun beginSave(call: PluginCall) {
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = call.getString("type") ?: "application/octet-stream"
            putExtra(Intent.EXTRA_TITLE, call.getString("filename") ?: "Document")
        }
        startActivityForResult(call, intent, "beginSaveResult")
    }

    @ActivityCallback
    private fun beginSaveResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val document = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || document == null) {
            call.resolve(JSObject()) // Cancelled: no handle.
            return
        }
        answer(call) {
            val handle = UUID.randomUUID().toString()
            outputs[handle] = Output(storage.openOutput(document), document, null, "")
            call.resolve(JSObject().put("handle", handle))
        }
    }

    /** Starts a print job: the bytes are collected in a private file and printed on `finishOutput`. */
    @PluginMethod
    fun beginPrint(call: PluginCall) = answer(call) {
        val directory = File(context.cacheDir, "print").apply { mkdirs() }
        val file = File.createTempFile("print-", ".pdf", directory)
        val handle = UUID.randomUUID().toString()
        outputs[handle] = Output(
            FileOutputStream(file),
            null,
            file,
            call.getString("title") ?: "Document",
        )
        call.resolve(JSObject().put("handle", handle))
    }

    @PluginMethod
    fun writeOutput(call: PluginCall) = answer(call) {
        val handle = call.getString("handle")
            ?: throw SafException("NOT_FOUND", "That file is not open any more.")
        val output = outputs[handle]
            ?: throw SafException("NOT_FOUND", "That file is not open any more.")
        val bytes = Base64.decode(call.getString("data") ?: "", Base64.NO_WRAP)
        try {
            output.stream.write(bytes)
        } catch (e: IOException) {
            discardOutput(handle)
            throw SafException("IO", "The file could not be written: ${e.message}", e)
        }
        call.resolve()
    }

    /** Closes the file (which is where a provider reports a failed upload) and starts a print job. */
    @PluginMethod
    fun finishOutput(call: PluginCall) = answer(call) {
        val handle = call.getString("handle")
        val output = handle?.let { outputs.remove(it) }
            ?: throw SafException("NOT_FOUND", "That file is not open any more.")
        try {
            output.stream.close()
        } catch (e: IOException) {
            output.document?.let { storage.deleteDocument(it) }
            output.printFile?.delete()
            throw SafException("IO", "The file could not be saved: ${e.message}", e)
        }
        val printFile = output.printFile
        if (printFile != null) {
            activity.runOnUiThread {
                val printManager = activity.getSystemService(Context.PRINT_SERVICE) as PrintManager
                printManager.print(
                    output.title,
                    PdfPrintAdapter(printFile, output.title),
                    PrintAttributes.Builder().build(),
                )
            }
        }
        call.resolve()
    }

    /** Gives up on a file that could not be written completely. */
    @PluginMethod
    fun abortOutput(call: PluginCall) {
        discardOutput(call.getString("handle"))
        call.resolve()
    }

    private fun discardOutput(handle: String?) {
        val output = handle?.let { outputs.remove(it) } ?: return
        try {
            output.stream.close()
        } catch (ignored: IOException) {
            // Already failing; nothing more to do with the stream.
        }
        output.document?.let { storage.deleteDocument(it) }
        output.printFile?.delete()
    }

    // --- Changes in the sync folder -------------------------------------------------------------

    /** Starts telling the web side (`folderChanged`) when the provider reports a change in the folder. */
    @PluginMethod
    fun watchFolder(call: PluginCall) = answer(call) {
        startWatching(uriParam(call))
        call.resolve()
    }

    /**
     * Replaces the observer in one step. Calls run on a pool of threads, so two `watchFolder`
     * calls in quick succession (the page subscribing again after a re-render) can overlap; without
     * the lock both would register an observer and only the last would ever be removed, leaving
     * a stray one that reports every change twice.
     */
    @Synchronized
    private fun startWatching(tree: Uri) {
        stopWatching()
        watcher = storage.watch(tree) {
            execute { notifyListeners("folderChanged", JSObject().put("uri", tree.toString())) }
        }
    }

    @PluginMethod
    fun unwatchFolder(call: PluginCall) {
        stopWatching()
        call.resolve()
    }

    @Synchronized
    private fun stopWatching() {
        watcher?.let { storage.unwatch(it) }
        watcher = null
    }

    // --- Files opened from other apps ---------------------------------------------------------

    /**
     * Called for the intent that started the app (Capacitor passes it on at startup) and for every
     * later one, since the activity is `singleTask`. The files are announced as an `openFiles`
     * event; Capacitor keeps events nobody listens to yet, so a cold start loses nothing.
     */
    override fun handleOnNewIntent(intent: Intent) {
        super.handleOnNewIntent(intent)
        if (!PdfIntents.isOpenIntent(intent) || PdfIntents.isReplay(intent)) return
        val uris = PdfIntents.contentUris(intent)
        if (uris.isEmpty()) return
        intent.putExtra(PdfIntents.HANDLED_EXTRA, true)
        val fallbackType = intent.type
        workers.execute {
            val files = describeAll(uris, fallbackType)
            if (files.length() == 0) return@execute
            // Back on the bridge's own thread, where it also handles `addListener`.
            execute { notifyListeners("openFiles", JSObject().put("files", files), true) }
        }
    }

    override fun handleOnDestroy() {
        super.handleOnDestroy()
        workers.shutdownNow()
        stopWatching()
        for (handle in streams.keys.toList()) closeQuietly(handle)
        for (handle in outputs.keys.toList()) discardOutput(handle)
    }

    // --- Helpers ------------------------------------------------------------------------------

    private fun describeAll(uris: Collection<Uri>, fallbackType: String?): JSArray {
        val files = JSArray()
        for (uri in uris) {
            val info = storage.describe(uri)
            files.put(
                JSObject().apply {
                    put("uri", uri.toString())
                    put("name", info.name)
                    put("size", info.size)
                    val type = info.mimeType ?: fallbackType
                    if (type != null) put("mimeType", type)
                },
            )
        }
        return files
    }

    private fun uriParam(call: PluginCall): Uri {
        val value = call.getString("uri") ?: throw SafException("NOT_FOUND", "A folder or file is needed.")
        return Uri.parse(value)
    }

    /** Runs [work] on this plugin's pool and rejects the call, with a code the web side knows, if it fails. */
    private fun answer(call: PluginCall, work: () -> Unit) {
        workers.execute {
            try {
                work()
            } catch (e: SafException) {
                call.reject(e.message ?: "The folder could not be used.", e.code, e)
            } catch (e: SecurityException) {
                call.reject("Glimmark no longer has access to that.", "PERMISSION_DENIED", e)
            } catch (e: Exception) {
                call.reject(e.message ?: "The folder could not be used.", "IO", e)
            }
        }
    }

    private companion object {
        const val PDF_MIME = "application/pdf"
        const val MAX_OPEN_STREAMS = 8
        const val DEFAULT_CHUNK = 512 * 1024
        const val MAX_CHUNK = 4 * 1024 * 1024
        val PDF_COPY = Regex("^pdf\\.[A-Za-z0-9_-]{1,128}\\.glimmark\\.pdf$")
    }
}
