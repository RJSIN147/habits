package expo.modules.habitsblocker

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.graphics.Color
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
    private val INK = Color.parseColor("#1B1440")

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
        val resting = SessionManager.breakLeft(c, session) > 0
        v.setTextViewText(R.id.habits_widget_detail, if (resting) "On a break" else session.name)
        if (resting) v.look(R.drawable.habits_biscuit_rest, R.drawable.habits_widget_mint, INK)
        else v.look(R.drawable.habits_biscuit_focus, R.drawable.habits_widget_blue, Color.WHITE)
      } else {
        v.setChronometer(R.id.habits_widget_timer, SystemClock.elapsedRealtime(), null, false)
        val streak = DayLog.streak(c)
        v.setTextViewText(
          R.id.habits_widget_streak,
          when (streak) { 0 -> "Let's go!"; 1 -> "1 day"; else -> "$streak days" }
        )
        v.look(R.drawable.habits_biscuit_ready, R.drawable.habits_widget_sun, INK)
        v.setTextViewText(R.id.habits_widget_detail, next(c, store))
      }
      c.packageManager.getLaunchIntentForPackage(c.packageName)?.let {
        v.setOnClickPendingIntent(R.id.habits_widget, PendingIntent.getActivity(c, 0, it, PendingIntent.FLAG_IMMUTABLE))
      }
      return v
    }

    private fun RemoteViews.look(art: Int, background: Int, ink: Int) {
      setImageViewResource(R.id.habits_widget_biscuit, art)
      setInt(R.id.habits_widget, "setBackgroundResource", background)
      for (id in intArrayOf(R.id.habits_widget_timer, R.id.habits_widget_streak, R.id.habits_widget_detail)) {
        setTextColor(id, ink)
      }
    }

    private fun next(c: Context, store: Store): String {
      val now = System.currentTimeMillis()
      val (schedule, at) = store.schedules.mapNotNull { s -> ScheduleMath.nextStart(s, now)?.let { s to it } }
        .minByOrNull { it.second }
        ?: return if (store.goalMinutes == 0) "Set a daily goal" else "Tap to focus"
      val day = if (DateUtils.isToday(at)) "" else DateFormat.format("EEE ", Date(at))
      return "${schedule.name}, $day${DateFormat.getTimeFormat(c).format(Date(at))}"
    }
  }
}
