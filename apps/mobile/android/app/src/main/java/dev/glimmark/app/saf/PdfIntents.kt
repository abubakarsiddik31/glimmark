package dev.glimmark.app.saf

import android.content.Intent
import android.net.Uri
import androidx.core.content.IntentCompat

/** Finds the files in an "Open with Glimmark" (VIEW) or "Share to Glimmark" (SEND) intent. */
object PdfIntents {
    /** Set on an intent once its files were handed to the web side, so a replay does not repeat them. */
    const val HANDLED_EXTRA = "dev.glimmark.app.OPEN_HANDLED"

    fun isOpenIntent(intent: Intent): Boolean =
        when (intent.action) {
            Intent.ACTION_VIEW, Intent.ACTION_SEND, Intent.ACTION_SEND_MULTIPLE -> true
            else -> false
        }

    /**
     * True when the intent was already handled, or Android replayed it because the user came back
     * to the app from the recent-apps list. Neither means a new file was opened.
     */
    fun isReplay(intent: Intent): Boolean =
        intent.getBooleanExtra(HANDLED_EXTRA, false) ||
            (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0

    /**
     * The `content://` URIs the intent carries. Senders put them in the data, in `EXTRA_STREAM`
     * or in the clip data, and which one varies by app, so all three are read. Other schemes
     * (web links, `file://`) are not something this app can read, so they are left out.
     */
    fun contentUris(intent: Intent): List<Uri> {
        val found = LinkedHashSet<Uri>()
        when (intent.action) {
            Intent.ACTION_VIEW -> intent.data?.let { found.add(it) }
            Intent.ACTION_SEND ->
                IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)
                    ?.let { found.add(it) }
            Intent.ACTION_SEND_MULTIPLE ->
                IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)
                    ?.let { found.addAll(it) }
            else -> return emptyList()
        }
        val clip = intent.clipData
        if (clip != null) {
            for (i in 0 until clip.itemCount) clip.getItemAt(i).uri?.let { found.add(it) }
        }
        return found.filter { it.scheme == "content" }
    }
}
