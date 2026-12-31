package expo.modules.donephone

import android.content.Context
import android.content.Intent
import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.drawable.Icon
import java.util.UUID

private const val START = "start"
private const val SECRET = "secret"

/** Only this app's own menu knows it, so that no other app can open Done with the microphone on. */
private fun secret(context: Context): String {
    val prefs = context.getSharedPreferences("shortcuts", Context.MODE_PRIVATE)
    return prefs.getString(SECRET, null)
        ?: UUID.randomUUID().toString().also { prefs.edit().putString(SECRET, it).apply() }
}

/** What was chosen in the menu of the app's icon, only once; otherwise null. */
fun takeStart(context: Context, intent: Intent?): String? {
    val start = intent?.getStringExtra(START) ?: return null
    val ours = intent.getStringExtra(SECRET) == secret(context)
    intent.removeExtra(START)
    return start.takeIf { ours }
}

/** What appears when the app's icon is held on the home screen. */
fun addShortcuts(context: Context) {
    val app = context.packageManager.getLaunchIntentForPackage(context.packageName)?.component ?: return
    fun shortcut(id: String, label: String, icon: Int) = ShortcutInfo.Builder(context, id)
        .setShortLabel(label)
        .setIcon(Icon.createWithResource(context, icon))
        .setIntent(Intent(Intent.ACTION_VIEW).setComponent(app).putExtra(START, id).putExtra(SECRET, secret(context)))
        .build()
    context.getSystemService(ShortcutManager::class.java).dynamicShortcuts = listOf(
        shortcut("speak", "Speak a task", R.drawable.shortcut_speak),
        shortcut("type", "Type a task", R.drawable.shortcut_type),
    )
}
