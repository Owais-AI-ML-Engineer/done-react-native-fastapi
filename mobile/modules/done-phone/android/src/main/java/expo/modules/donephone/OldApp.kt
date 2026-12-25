package expo.modules.donephone

import android.content.Context
import android.util.Base64
import java.security.GeneralSecurityException
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

private val FILES = listOf("account", "tasks", "settings", "profile", "updates")

/** What Done 1.x saved on this phone, with its logins and API keys decrypted; null if there is nothing. */
fun readOldApp(context: Context): Map<String, Map<String, Any?>>? {
    val files = FILES.associateWith { context.getSharedPreferences(it, Context.MODE_PRIVATE).all }
    if (files.values.all { it.isEmpty() }) return null
    return files.mapValues { (_, values) ->
        values.mapValues { (key, value) ->
            if (key.startsWith("refreshToken:") || key.startsWith("apiKeys")) decrypt(value as String)
            else value
        }
    }
}

fun clearOldApp(context: Context) =
    FILES.forEach { context.getSharedPreferences(it, Context.MODE_PRIVATE).edit().clear().apply() }

private fun decrypt(text: String): String? = try {
    val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    val data = Base64.decode(text, Base64.NO_WRAP)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    val key = keyStore.getKey("apiKeys", null) as SecretKey?
    cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, data, 0, 12))
    cipher.doFinal(data, 12, data.size - 12).decodeToString()
} catch (_: GeneralSecurityException) {
    null
}
