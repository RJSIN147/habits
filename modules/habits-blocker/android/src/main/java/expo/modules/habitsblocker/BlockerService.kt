package expo.modules.habitsblocker

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.util.Log

/** Runs while there is a session, a limit or a reminder. Checks which app is in front and reacts. */
class BlockerService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private lateinit var overlay: BlockOverlay
  private var tracker = ForegroundTracker()
  private val visits = VisitTracker()
  private val dailyUse = DailyUse()
  private var resting = false
  private var launchers = emptySet<String>()
  private var essential = emptySet<String>()
  private var lastSeen = 0L
  private var running = false
  private var nudgeApp: String? = null
  private var nudgeFrom = 0L

  private val tick = object : Runnable {
    override fun run() {
      check()
      if (running) handler.postDelayed(this, POLL_MS)
    }
  }

  private val screen = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      // No need to poll, or use battery, while the screen is off.
      if (intent.action == Intent.ACTION_SCREEN_OFF) pause() else resume()
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    overlay = BlockOverlay(this)
    launchers = Apps.launchers(this)
    essential = Apps.essential(this)
    val filter = IntentFilter(Intent.ACTION_SCREEN_OFF).apply { addAction(Intent.ACTION_SCREEN_ON) }
    if (Build.VERSION.SDK_INT >= 33) registerReceiver(screen, filter, RECEIVER_NOT_EXPORTED)
    else registerReceiver(screen, filter)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val session = Store(this).active
    // Android requires startForeground after every foreground start, even if we stop at once.
    val note = notification(session)
    if (Build.VERSION.SDK_INT >= 34) {
      startForeground(NOTE_ID, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    } else {
      startForeground(NOTE_ID, note)
    }
    if (!Store(this).needsService()) {
      stopSelf()
      return START_NOT_STICKY
    }
    if (getSystemService(PowerManager::class.java).isInteractive) resume()
    return START_STICKY
  }

  private fun resume() {
    if (running) return
    running = true
    tracker = ForegroundTracker()
    lastSeen = System.currentTimeMillis() - 2 * 60 * 60_000L
    handler.post(tick)
  }

  private fun pause() {
    running = false
    nudgeApp = null
    visits.screenOff(System.currentTimeMillis())
    dailyUse.reset()
    handler.removeCallbacks(tick)
    overlay.hide()
  }

  private fun check() {
    val store = Store(this)
    val session = store.active
    if (!store.needsService()) {
      pause()
      stopSelf()
      return
    }
    if (session != null && SessionManager.remaining(this, session) <= 0) {
      SessionManager.reconcile(applicationContext)
      return
    }
    try {
      val now = System.currentTimeMillis()
      // If the clock was set back, start reading again from the new time.
      if (now < lastSeen) lastSeen = now - 10_000
      Apps.events(this, lastSeen + 1, now).forEach {
        tracker.apply(it, launchers)
        lastSeen = maxOf(lastSeen, it.time)
      }
      val front = tracker.packages().filter { it !in essential }
      val onBreak = session != null && SessionManager.breakLeft(this, session) > 0
      if (resting && !onBreak) {
        // Puts the notification back to its usual text when a break runs out.
        getSystemService(NotificationManager::class.java).notify(NOTE_ID, notification(session))
        HabitsWidget.update(this)
      }
      resting = onBreak
      val blocked = session?.takeIf { !onBreak }?.let { s ->
        front.firstOrNull { BlockPolicy.isBlocked(it, s.mode, s.packages, essential) }
      }
      val timeUp = updateVisits(store, front, now)
      val gated = if (blocked == null) gatedLimit(store, front, now) else null
      when {
        blocked != null -> overlay.showBlocked(blocked, session!!)
        timeUp != null -> overlay.showTimeUp(timeUp, opensLeft(store, timeUp))
        // Stays until the person closes it, even though the app behind it is gone.
        overlay.isShowingTimeUp -> Unit
        gated != null -> showGate(store, gated)
        else -> overlay.hide()
      }
      nudge(store.nudgeMinutes, if (blocked == null && gated == null) front.firstOrNull() else null, now)
    } catch (e: RuntimeException) {
      // For example, a permission was turned off mid-session.
      Log.e("HabitsBlocker", "Check failed", e)
      overlay.hide()
    }
  }

  /** Ends opens for apps that were left, and returns a limit whose time just ran out. */
  private fun updateVisits(store: Store, front: List<String>, now: Long): Limit? {
    val today = DayLog.key(now)
    var timeUp: Limit? = null
    for (limit in store.limits) {
      val day = store.limitDay(today, limit.pkg)
      when (visits.update(limit.pkg, limit.pkg in front, isOpen(limit, day, front, now), now)) {
        // Leaving only matters when opens are counted.
        LimitStep.END_OPEN -> if (limit.dailyMinutes == 0) store.saveLimitDay(today, limit.pkg, day.copy(openUntil = 0))
        LimitStep.TIME_UP -> timeUp = limit
        LimitStep.NONE -> Unit
      }
    }
    return timeUp
  }

  private fun isOpen(limit: Limit, day: LimitDay, front: List<String>, now: Long): Boolean {
    val used = if (limit.dailyMinutes == 0) 0 else
      dailyUse.used(limit.pkg, limit.pkg in front, DayLog.key(now), now) {
        Apps.usage(this, DayLog.startOfDay(0), now)[limit.pkg] ?: 0
      }
    return LimitRules.isOpen(limit, day, now, used)
  }

  private fun opensLeft(store: Store, limit: Limit) =
    LimitRules.opensLeft(limit, store.limitDay(DayLog.today(), limit.pkg))

  private fun gatedLimit(store: Store, front: List<String>, now: Long): Limit? {
    if (front.isEmpty()) return null
    val today = DayLog.key(now)
    return store.limits.firstOrNull {
      it.pkg in front && !isOpen(it, store.limitDay(today, it.pkg), front, now)
    }
  }

  private fun showGate(store: Store, limit: Limit) {
    overlay.showGate(limit, opensLeft(store, limit)) {
      val now = System.currentTimeMillis()
      val today = DayLog.key(now)
      store.saveLimitDay(today, limit.pkg, LimitRules.open(limit, store.limitDay(today, limit.pkg), now))
      overlay.hide()
    }
  }

  /** Sends a gentle notification after a long stretch in the same app. */
  private fun nudge(everyMinutes: Int, app: String?, now: Long) {
    if (everyMinutes <= 0 || app == null || app != nudgeApp || now < nudgeFrom) {
      nudgeApp = app
      nudgeFrom = now
      return
    }
    if (now - nudgeFrom < everyMinutes * 60_000L) return
    nudgeFrom = now
    val manager = getSystemService(NotificationManager::class.java)
    val channel = "scroll_reminders"
    if (Build.VERSION.SDK_INT >= 26) {
      manager.createNotificationChannel(
        NotificationChannel(channel, "Scroll reminders", NotificationManager.IMPORTANCE_HIGH)
      )
    }
    @Suppress("DEPRECATION")
    val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, channel) else Notification.Builder(this)
    manager.notify(
      NUDGE_ID,
      builder.setSmallIcon(R.drawable.habits_notification)
        .setContentTitle("$everyMinutes minutes in ${Apps.label(this, app)}")
        .setContentText("Still what you want to be doing?")
        .setAutoCancel(true).build()
    )
  }

  private fun notification(session: Session?): Notification {
    val channel = "focus_session"
    if (Build.VERSION.SDK_INT >= 26) {
      getSystemService(NotificationManager::class.java).createNotificationChannel(
        NotificationChannel(channel, "Focus session", NotificationManager.IMPORTANCE_LOW)
          .apply { description = "Shown while Habits is blocking apps" }
      )
    }
    val open = packageManager.getLaunchIntentForPackage(packageName)?.let {
      PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE)
    }
    @Suppress("DEPRECATION")
    val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, channel) else Notification.Builder(this)
    builder.setSmallIcon(R.drawable.habits_notification)
      .setContentTitle(session?.name ?: "Habits")
      .setContentText(
        when {
          session == null -> "Watching your limits and reminders"
          SessionManager.breakLeft(this, session) > 0 -> "On a break. Your apps are open for now"
          session.beast -> "Locked until the timer ends"
          else -> "Your chosen apps are paused"
        }
      )
      .setContentIntent(open)
      .setOngoing(true)
    if (session != null) {
      builder.setWhen(System.currentTimeMillis() + SessionManager.remaining(this, session))
        .setShowWhen(true).setUsesChronometer(true)
      if (Build.VERSION.SDK_INT >= 24) builder.setChronometerCountDown(true)
    }
    return builder.build()
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    SessionManager.setRestartAlarm(applicationContext)
    super.onTaskRemoved(rootIntent)
  }

  override fun onDestroy() {
    pause()
    runCatching { unregisterReceiver(screen) }
    // Does nothing when the session finished normally.
    SessionManager.setRestartAlarm(applicationContext)
    super.onDestroy()
  }

  private companion object {
    const val POLL_MS = 400L
    const val NOTE_ID = 4201
    const val NUDGE_ID = 4202
  }
}
