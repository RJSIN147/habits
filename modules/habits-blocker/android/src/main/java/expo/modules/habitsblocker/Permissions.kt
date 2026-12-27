package expo.modules.habitsblocker

import android.app.AppOpsManager
import android.app.NotificationManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.os.Process
import android.provider.Settings

object Permissions {
  fun hasUsage(c: Context): Boolean {
    val ops = c.getSystemService(AppOpsManager::class.java)
    @Suppress("DEPRECATION")
    val mode = if (Build.VERSION.SDK_INT >= 29) {
      ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.packageName)
    } else {
      ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), c.packageName)
    }
    return mode == AppOpsManager.MODE_ALLOWED
  }

  fun status(c: Context): Map<String, Boolean> = mapOf(
    "usage" to hasUsage(c),
    "overlay" to Settings.canDrawOverlays(c),
    "alarms" to SessionManager.canUseExactAlarms(c),
    "notifications" to c.getSystemService(NotificationManager::class.java).areNotificationsEnabled(),
    "battery" to c.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(c.packageName)
  )

  fun open(c: Context, kind: String) {
    val app = Uri.parse("package:${c.packageName}")
    val intent = when (kind) {
      "usage" -> Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, app)
      "overlay" -> Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, app)
      "alarms" -> if (Build.VERSION.SDK_INT >= 31) Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, app) else details(app)
      "notifications" -> if (Build.VERSION.SDK_INT >= 26) {
        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, c.packageName)
      } else details(app)
      else -> details(app) // Battery: App info > Battery > Unrestricted.
    }
    try {
      c.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    } catch (e: ActivityNotFoundException) {
      // Some phones only accept the usage access page without an app address.
      val fallback = if (kind == "usage") Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS) else details(app)
      c.startActivity(fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
  }

  private fun details(app: Uri) = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app)
}
