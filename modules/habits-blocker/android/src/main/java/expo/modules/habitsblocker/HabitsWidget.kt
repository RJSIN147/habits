package expo.modules.habitsblocker

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.os.SystemClock
import android.text.format.DateFormat
import android.text.format.DateUtils
import android.view.View
import android.widget.RemoteViews
import java.util.Date

/** The home screen widget: the running session, or the streak and what comes next. */
class HabitsWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = update(context)

  companion object {
    /** Asks the home screen to add the widget. False if it does not support that. */
    fun offer(c: Context): Boolean {
      if (Build.VERSION.SDK_INT < 26) return false
      val manager = AppWidgetManager.getInstance(c) ?: return false
      return manager.isRequestPinAppWidgetSupported &&
        manager.requestPinAppWidget(ComponentName(c, HabitsWidget::class.java), null, null)
    }

    fun update(c: Context) {
      val manager = AppWidgetManager.getInstance(c) ?: return
      val me = ComponentName(c, HabitsWidget::class.java)
      if (manager.getAppWidgetIds(me).isEmpty()) return
      manager.updateAppWidget(me, views(c))
    }

    private fun views(c: Context): RemoteViews {
      val store = Store(c)
      val session = store.active
      val v = RemoteViews(c.packageName, R.layout.habits_widget)
      v.setViewVisibility(R.id.habits_widget_timer, if (session != null) View.VISIBLE else View.GONE)
      v.setViewVisibility(R.id.habits_widget_streak, if (session == null) View.VISIBLE else View.GONE)
      if (session != null) {
        // Android counts down by itself, so the widget needs no updates while a session runs.
        v.setChronometer(
          R.id.habits_widget_timer, SystemClock.elapsedRealtime() + SessionManager.remaining(c, session), null, true
        )
        v.setChronometerCountDown(R.id.habits_widget_timer, true)
        v.setTextViewText(R.id.habits_widget_title, session.name)
        v.setTextViewText(
          R.id.habits_widget_detail,
          when {
            SessionManager.breakLeft(c, session) > 0 -> "On a break"
            session.beast -> "Locked until the timer ends"
            else -> "Your chosen apps are paused"
          }
        )
      } else {
        v.setChronometer(R.id.habits_widget_timer, SystemClock.elapsedRealtime(), null, false)
        val streak = DayLog.streak(c)
        v.setTextViewText(R.id.habits_widget_title, "Streak")
        v.setTextViewText(R.id.habits_widget_streak, if (streak == 1) "1 day" else "$streak days")
        v.setTextViewText(R.id.habits_widget_detail, next(c, store))
      }
      c.packageManager.getLaunchIntentForPackage(c.packageName)?.let {
        v.setOnClickPendingIntent(R.id.habits_widget, PendingIntent.getActivity(c, 0, it, PendingIntent.FLAG_IMMUTABLE))
      }
      return v
    }

    private fun next(c: Context, store: Store): String {
      val now = System.currentTimeMillis()
      val (schedule, at) = store.schedules.mapNotNull { s -> ScheduleMath.nextStart(s, now)?.let { s to it } }
        .minByOrNull { it.second }
        ?: return if (store.goalMinutes == 0) "Set a daily goal to start one" else "Tap to start a session"
      val day = if (DateUtils.isToday(at)) "" else DateFormat.format("EEE ", Date(at))
      return "Next: ${schedule.name}, $day${DateFormat.getTimeFormat(c).format(Date(at))}"
    }
  }
}
