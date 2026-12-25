package expo.modules.donephone

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInstaller
import android.os.Build
import androidx.core.content.ContextCompat
import androidx.core.content.IntentCompat
import expo.modules.kotlin.exception.CodedException
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private const val ACTION = "expo.modules.donephone.INSTALL_RESULT"

/**
 * Downloads the app and hands it to Android, which installs it only if it is signed with the
 * same key as this one. Android asks the user first where it has to.
 */
suspend fun installUpdate(context: Context, url: String, onProgress: (Int) -> Unit) {
    val result = CompletableDeferred<Unit>()
    val receiver = object : BroadcastReceiver() {
        override fun onReceive(receiverContext: Context, intent: Intent) {
            when (intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
                PackageInstaller.STATUS_PENDING_USER_ACTION ->
                    IntentCompat.getParcelableExtra(intent, Intent.EXTRA_INTENT, Intent::class.java)
                        ?.let { context.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
                PackageInstaller.STATUS_SUCCESS, PackageInstaller.STATUS_FAILURE_ABORTED ->
                    result.complete(Unit)
                else -> {
                    val reason = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE).orEmpty()
                    result.completeExceptionally(
                        CodedException("ERR_INSTALL", "The update failed. $reason", null)
                    )
                }
            }
        }
    }
    ContextCompat.registerReceiver(
        context, receiver, IntentFilter(ACTION), ContextCompat.RECEIVER_NOT_EXPORTED,
    )
    try {
        withContext(Dispatchers.IO) { download(context, url, onProgress) }
        result.await()
    } finally {
        context.unregisterReceiver(receiver)
    }
}

private fun download(context: Context, url: String, onProgress: (Int) -> Unit) {
    val installer = context.packageManager.packageInstaller
    val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
    params.setAppPackageName(context.packageName)
    if (Build.VERSION.SDK_INT >= 31) {
        params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
    }
    val id = installer.createSession(params)
    try {
        installer.openSession(id).use { session ->
            val connection = URL(url).openConnection() as HttpURLConnection
            connection.connectTimeout = 10_000
            connection.readTimeout = 20_000
            val size = connection.contentLengthLong
            session.openWrite("Done.apk", 0, size).use { output ->
                connection.inputStream.use { input ->
                    val buffer = ByteArray(64 * 1024)
                    var done = 0L
                    var shown = -1
                    while (true) {
                        val count = input.read(buffer)
                        if (count < 0) break
                        output.write(buffer, 0, count)
                        done += count
                        val percent = if (size > 0) (done * 100 / size).toInt() else 0
                        if (percent != shown) onProgress(percent)
                        shown = percent
                    }
                }
                session.fsync(output)
            }
            val intent = PendingIntent.getBroadcast(
                context, id, Intent(ACTION).setPackage(context.packageName),
                PendingIntent.FLAG_UPDATE_CURRENT or
                    if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0,
            )
            session.commit(intent.intentSender)
        }
    } catch (e: IOException) {
        installer.abandonSession(id)
        throw e
    }
}
