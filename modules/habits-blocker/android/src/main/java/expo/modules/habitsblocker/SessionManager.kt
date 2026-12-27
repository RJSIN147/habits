package expo.modules.habitsblocker

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import java.util.UUID

/** The only place sessions start and end. Safe to call from the app, the service or an alarm. */
object SessionManager {
  private const val TAG = "HabitsBlocker"
  @Volatile var onChange: (() -> Unit)? = null

  private fun bootCount(c: Context) = Settings.Global.getInt(c.contentResolver, Settings.Global.BOOT_COUNT, 0)

  fun remaining(c: Context, s: Session): Long =
    s.remaining(System.currentTimeMillis(), SystemClock.elapsedRealtime(), bootCount(c))

  @Synchronized
  fun start(
    c: Context, name: String, mode: BlockMode, packages: Set<String>, beast: Boolean,
    durationMs: Long, scheduleId: String? = null, breakMs: Long = 0
  ): Session {
    val store = Store(c)
    check(store.active == null) { "A session is already running." }
    require(durationMs in 60_000..24 * 60 * 60_000L) { "A session must last between 1 minute and 24 hours." }
    // A late start can leave less time than planned, so the break shrinks to fit.
    val pause = breakMs.coerceIn(0, durationMs / 3)
    val now = System.currentTimeMillis()
    val s = Session(
      UUID.randomUUID().toString(), name, mode, packages, beast,
      now, now + durationMs, SystemClock.elapsedRealtime(), bootCount(c), scheduleId,
      account = store.account, breakMs = pause
    )
    store.active = s
    syncService(c)
    setAlarms(c)
    // Reading a week of usage takes a moment, so blocking starts first.
    val scored = s.copy(earnsXp = earnsXp(c, mode, packages))
    store.active = scored
    changed(c)
    return scored
  }

  /** Remembers who is signed in, so sessions started by a schedule are credited too. */
  @Synchronized
  fun setAccount(c: Context, id: String?) {
    val store = Store(c)
    val switched = store.account != id
    store.account = id
    val claimed = id != null && store.claimHistory(id)
    if (switched || claimed) changed(c)
  }

  @Synchronized
  fun importSessions(c: Context, account: String, sessions: org.json.JSONArray) {
    if (Store(c).importHistory(account, sessions)) changed(c)
  }

  @Synchronized
  fun deleteSessions(c: Context, account: String) {
    Store(c).deleteHistory(account)
    changed(c)
  }

  fun earnsXp(c: Context, mode: BlockMode, packages: Set<String>): Boolean {
    if (!Permissions.hasUsage(c)) return false
    val now = System.currentTimeMillis()
    return XpRules.earns(Apps.usage(c, now - 7 * 24 * 60 * 60_000L, now), mode, packages, Apps.essential(c))
  }

  /** Tells the screens and the widget that something is different. */
  private fun changed(c: Context) {
    HabitsWidget.update(c)
    onChange?.invoke()
  }

  fun breakLeft(c: Context, s: Session): Long = s.breakLeft(SystemClock.elapsedRealtime(), bootCount(c))

  @Synchronized
  fun startBreak(c: Context) {
    val store = Store(c)
    val s = checkNotNull(store.active) { "No session is running." }
    check(s.breakMs > 0 && s.breakAt == 0L) { "This session has no break left." }
    store.active = s.copy(breakAt = SystemClock.elapsedRealtime(), breakBoot = bootCount(c))
    syncService(c)
    changed(c)
  }

  @Synchronized
  fun endBreak(c: Context) {
    val store = Store(c)
    val s = store.active ?: return
    if (breakLeft(c, s) <= 0) return
    store.active = s.copy(breakMs = s.breakTaken(SystemClock.elapsedRealtime(), bootCount(c)))
    syncService(c)
    changed(c)
  }

  @Synchronized
  fun endEarly(c: Context) {
    val store = Store(c)
    val s = store.active ?: return
    if (remaining(c, s) > 0) check(!s.beast) { "Locked sessions cannot be ended early." }
    s.scheduleId?.let { store.skip(it, s.endsAt) }
    finish(c, s, completed = remaining(c, s) <= 0)
    reconcile(c)
  }

  private fun finish(c: Context, s: Session, completed: Boolean) {
    val store = Store(c)
    val planned = s.endsAt - s.startedAt
    val rested = s.breakTaken(SystemClock.elapsedRealtime(), bootCount(c))
    val focused = ((if (completed) planned else planned - remaining(c, s)) - rested).coerceAtLeast(0)
    store.addHistory(s, minOf(System.currentTimeMillis(), s.endsAt), completed, focused)
    store.active = null
    syncService(c)
    changed(c)
  }

  /** Brings the real state in line with the clock. Called on launch, boot, alarms and time changes. */
  @Synchronized
  fun reconcile(c: Context) {
    val store = Store(c)
    store.active?.let { if (remaining(c, it) <= 0) finish(c, it, completed = true) }
    if (store.active == null) {
      val now = System.currentTimeMillis()
      val due = store.schedules.firstNotNullOfOrNull { s ->
        ScheduleMath.currentWindow(s, now)
          ?.takeIf { now >= store.skippedUntil(s.id) && it.end - now >= 60_000 }
          ?.let { s to it }
      }
      if (due != null) {
        val (s, window) = due
        start(c, s.name, s.mode, s.packages, s.beast, minOf(window.end - now, 24 * 60 * 60_000L), s.id, s.breakMinutes * 60_000L)
        return
      }
    }
    syncService(c)
    setAlarms(c)
    HabitsWidget.update(c)
  }

  /** Starts, refreshes or stops the watcher to match what there is to watch. */
  fun syncService(c: Context) {
    val intent = Intent(c, BlockerService::class.java)
    if (!Store(c).needsService()) {
      c.stopService(intent)
      return
    }
    try {
      if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(intent) else c.startService(intent)
      Store(c).lastError = null
    } catch (e: RuntimeException) {
      // Android can refuse a background start. Keep the session and show the reason in the app.
      Log.e(TAG, "Could not start the blocking service", e)
      Store(c).lastError = e.message ?: e.javaClass.simpleName
    }
  }

  fun canUseExactAlarms(c: Context): Boolean =
    Build.VERSION.SDK_INT < 31 || c.getSystemService(AlarmManager::class.java).canScheduleExactAlarms()

  private fun setAlarms(c: Context) {
    val store = Store(c)
    val now = System.currentTimeMillis()
    setAlarm(c, 1, store.schedules.mapNotNull { ScheduleMath.nextStart(it, now) }.minOrNull())
    setAlarm(c, 2, store.active?.let { now + remaining(c, it) })
    // Just after midnight, to record the day that ended.
    setAlarm(c, 4, DayLog.startOfDay(1) + 5 * 60_000L)
    val soon = now + Reminders.AHEAD_MS
    setAlarm(c, 5, if (!store.reminders) null
      else store.schedules.mapNotNull { ScheduleMath.nextStart(it, soon) }.minOrNull()?.let { it - Reminders.AHEAD_MS },
      Reminders.SCHEDULE)
    val evening = DayLog.startOfDay(0) + Reminders.EVENING_MS
    setAlarm(c, 6, if (!store.reminders || store.goalMinutes == 0) null
      else if (evening > now) evening else DayLog.startOfDay(1) + Reminders.EVENING_MS,
      Reminders.GOAL)
  }

  /** Brings the service back soon if the system or a battery saver removed it mid-session. */
  fun setRestartAlarm(c: Context) {
    if (Store(c).needsService()) setAlarm(c, 3, System.currentTimeMillis() + 2_000)
  }

  private fun setAlarm(c: Context, code: Int, at: Long?, action: String = "expo.modules.habitsblocker.RECONCILE") {
    val alarms = c.getSystemService(AlarmManager::class.java)
    val pending = PendingIntent.getBroadcast(
      c, code, Intent(c, ReconcileReceiver::class.java).setAction(action),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    when {
      at == null -> alarms.cancel(pending)
      canUseExactAlarms(c) -> alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending)
      else -> alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending)
    }
  }
}
