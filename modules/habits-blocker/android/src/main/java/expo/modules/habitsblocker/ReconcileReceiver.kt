package expo.modules.habitsblocker

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/** Runs on our own alarms, after a reboot or update, and when the clock or time zone changes. */
class ReconcileReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val app = context.applicationContext
    SessionManager.reconcile(app)
    // Reading a week of events can take a moment, so it stays off the main thread.
    val pending = goAsync()
    Thread {
      try {
        DayLog.update(app)
        Reminders.show(app, intent.action)
        HabitsWidget.update(app)
      } catch (e: RuntimeException) {
        Log.e("HabitsBlocker", "Could not record the day", e)
      } finally {
        pending.finish()
      }
    }.start()
  }
}
