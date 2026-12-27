package expo.modules.habitsblocker

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.os.Build

/** Two gentle notifications: before a schedule starts, and in the evening if there is a goal. */
object Reminders {
  const val AHEAD_MS = 10 * 60_000L
  const val EVENING_MS = 20 * 60 * 60_000L
  const val SCHEDULE = "expo.modules.habitsblocker.REMIND_SCHEDULE"
  const val GOAL = "expo.modules.habitsblocker.REMIND_GOAL"

  fun show(c: Context, action: String?) {
    val store = Store(c)
    if (!store.reminders) return
    val now = System.currentTimeMillis()
    when (action) {
      SCHEDULE -> {
        if (store.active != null) return
        val next = store.schedules
          .firstOrNull { s -> ScheduleMath.nextStart(s, now)?.let { it - now <= AHEAD_MS + 60_000 } == true } ?: return
        notify(c, 21, "${next.name} starts in 10 minutes", "Finish what you are doing in the apps it pauses.")
      }
      GOAL -> {
        if (!Permissions.hasUsage(c)) return
        val used = DayLog.counted(c, DayLog.startOfDay(0), now)
        ReminderText.goal(used, store.goalMinutes, DayLog.streak(c))?.let { (title, body) -> notify(c, 22, title, body) }
      }
    }
  }

  private fun notify(c: Context, id: Int, title: String, body: String) {
    val manager = c.getSystemService(NotificationManager::class.java)
    val channel = "reminders"
    if (Build.VERSION.SDK_INT >= 26) {
      manager.createNotificationChannel(
        NotificationChannel(channel, "Schedule and goal reminders", NotificationManager.IMPORTANCE_DEFAULT)
      )
    }
    @Suppress("DEPRECATION")
    val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(c, channel) else Notification.Builder(c)
    val open = c.packageManager.getLaunchIntentForPackage(c.packageName)
      ?.let { PendingIntent.getActivity(c, 0, it, PendingIntent.FLAG_IMMUTABLE) }
    manager.notify(
      id,
      builder.setSmallIcon(R.drawable.habits_notification).setContentTitle(title).setContentText(body)
        .setContentIntent(open).setAutoCancel(true).build()
    )
  }
}
