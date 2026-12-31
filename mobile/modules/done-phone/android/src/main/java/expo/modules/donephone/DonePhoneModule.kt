package expo.modules.donephone

import android.content.Context
import android.content.Intent
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.IOException

private const val SAVE_FILE = 7301

/** The few things that only Android itself can do. */
class DonePhoneModule : Module() {
    private val context: Context
        get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

    private var saving: Promise? = null
    private var textToSave = ""

    override fun definition() = ModuleDefinition {
        Name("DonePhone")
        Events("onProgress", "onOpened")

        View(PullView::class) {
            Events("onPull", "onLetGo")
            Prop("active") { view: PullView, active: Boolean -> view.active = active }
        }

        /** Shows Google's own account chooser. */
        AsyncFunction("chooseGoogleAccount") Coroutine { clientId: String, nonceHash: String ->
            val activity = appContext.throwingActivity
            val option = GetSignInWithGoogleOption.Builder(clientId).setNonce(nonceHash).build()
            val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
            val account = try {
                val result = CredentialManager.create(activity).getCredential(activity, request)
                GoogleIdTokenCredential.createFrom(result.credential.data)
            } catch (e: GetCredentialCancellationException) {
                throw CodedException("ERR_CANCELLED", "Google login was cancelled.", e)
            } catch (e: GetCredentialException) {
                throw CodedException("ERR_GOOGLE", "Google login failed. ${e.message.orEmpty()}", e)
            }
            return@Coroutine mapOf("email" to account.id, "idToken" to account.idToken)
        }

        /** Returns when the user cancels; after a successful update the app is closed. */
        AsyncFunction("installUpdate") Coroutine { url: String ->
            try {
                installUpdate(context, url) { percent -> sendEvent("onProgress", mapOf("percent" to percent)) }
            } catch (e: IOException) {
                throw CodedException("ERR_DOWNLOAD", "The download failed. Check your internet connection.", e)
            }
        }

        /** Asks where to save [text] as a file. Returns false when the user cancels. */
        AsyncFunction("saveFile") { name: String, text: String, promise: Promise ->
            val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/json").putExtra(Intent.EXTRA_TITLE, name)
            appContext.throwingActivity.startActivityForResult(intent, SAVE_FILE)
            saving?.resolve(false)
            saving = promise
            textToSave = text
        }
        OnActivityResult { _, (requestCode, _, data) ->
            val promise = saving
            if (requestCode != SAVE_FILE || promise == null) return@OnActivityResult
            saving = null
            val uri = data?.data ?: return@OnActivityResult promise.resolve(false)
            try {
                val file = context.contentResolver.openOutputStream(uri, "wt") ?: throw IOException("No file")
                file.use { it.write(textToSave.toByteArray()) }
                promise.resolve(true)
            } catch (e: Exception) {
                promise.reject("ERR_FILE", "The file couldn't be saved.", e)
            }
        }

        OnCreate { appContext.reactContext?.let(::addShortcuts) }
        // The app asks with takeStart what was chosen in the menu of its icon.
        OnNewIntent {
            appContext.currentActivity?.intent = it
            sendEvent("onOpened")
        }
        Function("takeStart") { takeStart(context, appContext.currentActivity?.intent) }
    }
}
