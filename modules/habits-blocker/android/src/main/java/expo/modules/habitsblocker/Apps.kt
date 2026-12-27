package expo.modules.habitsblocker

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.Uri
import android.telecom.TelecomManager
import java.io.File

object Apps {
  fun launchers(c: Context): Set<String> {
    val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
    // Settings also answers this intent, as a fallback home. It is not a launcher.
    return c.packageManager.queryIntentActivities(home, 0)
      .map { it.activityInfo.packageName }.filter { it != "com.android.settings" }.toSet()
  }

  /** Never blocked: calls, home, system screens and this app. */
  fun essential(c: Context): Set<String> = launchers(c) + setOfNotNull(
    c.packageName,
    c.getSystemService(TelecomManager::class.java)?.defaultDialerPackage,
    "android", "com.android.systemui", "com.android.settings", "com.android.phone",
    "com.android.server.telecom", "com.android.emergency", "com.samsung.android.incallui",
    "com.samsung.android.dialer", "com.google.android.dialer", "com.sec.android.app.safetyassurance",
    "com.android.permissioncontroller", "com.google.android.permissioncontroller",
    "com.android.packageinstaller", "com.google.android.packageinstaller"
  )

  fun label(c: Context, pkg: String): String = runCatching {
    c.packageManager.getApplicationLabel(c.packageManager.getApplicationInfo(pkg, 0)).toString()
  }.getOrDefault(pkg)

  fun installed(c: Context): List<Map<String, Any?>> {
    val pm = c.packageManager
    val skip = essential(c)
    val main = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
    return pm.queryIntentActivities(main, 0)
      .map { it.activityInfo.applicationInfo }
      .distinctBy { it.packageName }
      .filter { it.packageName !in skip }
      .map {
        mapOf(
          "packageName" to it.packageName,
          "label" to pm.getApplicationLabel(it).toString(),
          "icon" to icon(c, it.packageName)
        )
      }
      .sortedBy { (it["label"] as String).lowercase() }
  }

  /** Writes the icon to the cache once and returns a file address React Native can show. */
  fun icon(c: Context, pkg: String): String? = runCatching {
    val version = c.packageManager.getPackageInfo(pkg, 0).lastUpdateTime
    val file = File(File(c.cacheDir, "app-icons").apply { mkdirs() }, "$pkg-$version.png")
    if (!file.exists()) {
      val size = 144
      val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
      c.packageManager.getApplicationIcon(pkg).apply {
        setBounds(0, 0, size, size)
        draw(Canvas(bitmap))
      }
      file.outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }
    Uri.fromFile(file).toString()
  }.getOrNull()

  /** Foreground time per app, without the home screen, system screens or Habits itself. */
  fun usage(c: Context, from: Long, to: Long): Map<String, Long> {
    val hidden = launchers(c) + setOf("com.android.systemui", c.packageName)
    // Read a little earlier, so an app already open at the start is counted.
    return UsageMath.totals(events(c, from - 3 * 60 * 60_000L, to), from, to).filterKeys { it !in hidden }
  }

  fun events(c: Context, from: Long, to: Long): List<AppEvent> {
    val raw = c.getSystemService(UsageStatsManager::class.java).queryEvents(from, to) ?: return emptyList()
    val out = ArrayList<AppEvent>()
    val e = UsageEvents.Event()
    while (raw.hasNextEvent()) {
      raw.getNextEvent(e)
      // Numbers, because some of these constants are newer than our oldest supported Android.
      val kind = when (e.eventType) {
        1 -> AppEventKind.RESUMED
        2, 23 -> AppEventKind.PAUSED
        16 -> AppEventKind.SCREEN_OFF
        26 -> AppEventKind.SHUTDOWN
        else -> null
      } ?: continue
      out.add(AppEvent(e.timeStamp, kind, e.packageName ?: "", e.className ?: ""))
    }
    return out
  }
}
