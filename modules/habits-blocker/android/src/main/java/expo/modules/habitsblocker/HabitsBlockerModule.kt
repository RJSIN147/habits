package expo.modules.habitsblocker

import android.content.Context
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.util.UUID
import org.json.JSONArray

class SessionOptions : Record {
  @Field var name: String = "Focus"
  @Field var mode: String = "chosen"
  @Field var packages: List<String> = emptyList()
  @Field var beast: Boolean = false
  @Field var minutes: Double = 25.0
  @Field var breakMinutes: Int = 0
}

class ScheduleOptions : Record {
  @Field var id: String? = null
  @Field var name: String = "Focus"
  @Field var mode: String = "chosen"
  @Field var packages: List<String> = emptyList()
  @Field var beast: Boolean = false
  @Field var days: List<Int> = emptyList()
  @Field var startMinute: Int = 540
  @Field var endMinute: Int = 1020
  @Field var enabled: Boolean = true
  @Field var breakMinutes: Int = 0
}

class HabitsBlockerModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("HabitsBlocker")
    Events("onSessionChange")

    OnCreate {
      SessionManager.onChange = { sendEvent("onSessionChange", emptyMap<String, Any>()) }
      appContext.reactContext?.applicationContext?.let { SessionManager.reconcile(it) }
    }
    OnDestroy { SessionManager.onChange = null }
    OnActivityEntersForeground { SessionManager.reconcile(context) }

    Function("getPermissions") { Permissions.status(context) }
    Function("openPermission") { kind: String -> Permissions.open(context, kind) }

    // Data crosses to JavaScript as JSON text and is typed on the other side.
    Function("getState") {
      val store = Store(context)
      val active = store.active?.let {
        Store.toJson(it).put("remainingMs", SessionManager.remaining(context, it))
          .put("breakLeftMs", SessionManager.breakLeft(context, it))
      }
      org.json.JSONObject()
        .put("active", active ?: org.json.JSONObject.NULL)
        .put("schedules", JSONArray(store.schedules.map { Store.toJson(it) }))
        .put("limits", JSONArray(store.limits.map {
          val day = store.limitDay(DayLog.today(), it.pkg)
          org.json.JSONObject()
            .put("packageName", it.pkg).put("label", Apps.label(context, it.pkg)).put("icon", Apps.icon(context, it.pkg))
            .put("opensPerDay", it.opensPerDay).put("minutesPerOpen", it.minutesPerOpen)
            .put("dailyMinutes", it.dailyMinutes)
            .put("opensToday", day.opens).put("brokenToday", day.broken)
        }))
        .put("account", store.account ?: org.json.JSONObject.NULL)
        .put("goalMinutes", store.goalMinutes)
        .put("goalExcluded", JSONArray(store.goalExcluded.toList()))
        .put("reminders", store.reminders)
        .put("nudgeMinutes", store.nudgeMinutes)
        .put("lastError", store.lastError ?: org.json.JSONObject.NULL)
        .toString()
    }
    Function("getHistory") { JSONArray(Store(context).history()).toString() }

    AsyncFunction("startSession") { o: SessionOptions ->
      check(Permissions.hasUsage(context)) { "Usage access is off." }
      check(android.provider.Settings.canDrawOverlays(context)) { "Display over other apps is off." }
      SessionManager.start(
        context, o.name, BlockMode.from(o.mode), o.packages.toSet(), o.beast, (o.minutes * 60_000).toLong(),
        breakMs = o.breakMinutes * 60_000L
      )
      Unit
    }
    AsyncFunction("addWidget") { HabitsWidget.offer(context) }
    AsyncFunction("startBreak") { SessionManager.startBreak(context) }
    AsyncFunction("endBreak") { SessionManager.endBreak(context) }
    AsyncFunction("importSessions") { account: String, json: String ->
      SessionManager.importSessions(context, account, JSONArray(json))
    }

    AsyncFunction("setAccount") { id: String? -> SessionManager.setAccount(context, id) }
    AsyncFunction("deleteSessions") { account: String -> SessionManager.deleteSessions(context, account) }

    AsyncFunction("earnsXp") { mode: String, packages: List<String> ->
      SessionManager.earnsXp(context, BlockMode.from(mode), packages.toSet())
    }
    AsyncFunction("endSession") { SessionManager.endEarly(context) }

    AsyncFunction("saveSchedule") { o: ScheduleOptions ->
      require(o.startMinute in 0..1439 && o.endMinute in 0..1439) { "Times must be within one day." }
      require(o.days.all { it in 1..7 }) { "Days must be 1 to 7." }
      val s = Schedule(
        o.id ?: UUID.randomUUID().toString(), o.name, BlockMode.from(o.mode), o.packages.toSet(), o.beast,
        o.days.toSet(), o.startMinute, o.endMinute, o.enabled, o.breakMinutes.coerceIn(0, 60)
      )
      val store = Store(context)
      val others = store.schedules
      store.schedules = if (others.any { it.id == s.id }) others.map { if (it.id == s.id) s else it } else others + s
      SessionManager.reconcile(context)
      s.id
    }
    AsyncFunction("deleteSchedule") { id: String ->
      val store = Store(context)
      store.schedules = store.schedules.filter { it.id != id }
      SessionManager.reconcile(context)
    }

    // Each change records finished days first, so new settings never rewrite the past.
    AsyncFunction("setGoal") { minutes: Int ->
      require(minutes in 0..1440) { "The goal must be within one day." }
      DayLog.update(context)
      val store = Store(context)
      if (store.goalMinutes == 0) store.goalSince = DayLog.today()
      store.goalMinutes = minutes
      SessionManager.reconcile(context)
    }
    AsyncFunction("setGoalExcluded") { packages: List<String> ->
      DayLog.update(context)
      Store(context).goalExcluded = packages.toSet()
    }
    AsyncFunction("setReminders") { on: Boolean ->
      Store(context).reminders = on
      SessionManager.reconcile(context)
    }
    AsyncFunction("setNudge") { minutes: Int ->
      require(minutes in 0..240) { "Choose up to 4 hours." }
      Store(context).nudgeMinutes = minutes
      SessionManager.syncService(context)
    }
    AsyncFunction("saveLimits") { packages: List<String>, opens: Int, minutes: Int, daily: Int ->
      require(daily in 0..720) { "Choose up to 12 hours a day." }
      require(opens in 1..50 && minutes in 1..120) { "Choose 1 to 50 opens of 1 to 120 minutes." }
      DayLog.update(context)
      val store = Store(context)
      val old = store.limits.associateBy { it.pkg }
      store.limits = store.limits.filter { it.pkg !in packages } +
        packages.map { Limit(it, opens, minutes, old[it]?.since ?: DayLog.today(), daily) }
      SessionManager.syncService(context)
    }
    AsyncFunction("deleteLimit") { pkg: String ->
      DayLog.update(context)
      val store = Store(context)
      store.limits = store.limits.filter { it.pkg != pkg }
      SessionManager.syncService(context)
    }
    AsyncFunction("getDays") {
      DayLog.update(context)
      JSONArray(Store(context).days()).toString()
    }

    AsyncFunction("getInstalledApps") { Apps.installed(context) }

    AsyncFunction("getUsage") { from: Double, to: Double ->
      Apps.usage(context, from.toLong(), to.toLong())
        .entries.sortedByDescending { it.value }
        .map {
          mapOf(
            "packageName" to it.key, "label" to Apps.label(context, it.key),
            "icon" to Apps.icon(context, it.key), "ms" to it.value.toDouble()
          )
        }
    }
  }
}
