package expo.modules.habitsblocker

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** Small on-device store. Kotlin owns it so blocking never depends on JavaScript. */
class Store(context: Context) {
  private val prefs = context.applicationContext.getSharedPreferences("habits_blocker", Context.MODE_PRIVATE)

  var active: Session?
    get() = prefs.getString("active", null)?.let { runCatching { sessionFrom(JSONObject(it)) }.getOrNull() }
    set(value) = write("active", value?.let { toJson(it).toString() })

  /** The signed-in account's id, or null. */
  var account: String?
    get() = prefs.getString("account", null)
    set(value) = write("account", value)

  var schedules: List<Schedule>
    get() = array("schedules").mapNotNull { runCatching { scheduleFrom(it) }.getOrNull() }
    set(value) = write("schedules", JSONArray(value.map { toJson(it) }).toString())

  var limits: List<Limit>
    get() = array("limits").map { Limit(it.getString("pkg"), it.getInt("opens"), it.getInt("minutes"), it.getString("since")) }
    set(value) = write("limits", JSONArray(value.map {
      JSONObject().put("pkg", it.pkg).put("opens", it.opensPerDay).put("minutes", it.minutesPerOpen).put("since", it.since)
    }).toString())

  var goalMinutes: Int
    get() = prefs.getInt("goalMinutes", 0)
    set(value) { prefs.edit().putInt("goalMinutes", value).commit() }

  /** First day the goal counts, as yyyy-MM-dd. */
  var goalSince: String
    get() = prefs.getString("goalSince", "") ?: ""
    set(value) = write("goalSince", value)

  var nudgeMinutes: Int
    get() = prefs.getInt("nudgeMinutes", 0)
    set(value) { prefs.edit().putInt("nudgeMinutes", value).commit() }

  fun limitDay(date: String, pkg: String): LimitDay =
    array("limitDays").lastOrNull { it.getString("date") == date && it.getString("pkg") == pkg }
      ?.let { LimitDay(it.getInt("opens"), it.getLong("openUntil"), it.getBoolean("broken")) } ?: LimitDay()

  fun saveLimitDay(date: String, pkg: String, day: LimitDay) {
    val others = array("limitDays").filterNot { it.getString("date") == date && it.getString("pkg") == pkg }
    val entry = JSONObject().put("date", date).put("pkg", pkg)
      .put("opens", day.opens).put("openUntil", day.openUntil).put("broken", day.broken)
    write("limitDays", JSONArray((others + entry).takeLast(400)).toString())
  }

  /** Finished days, oldest first. */
  fun days(): List<JSONObject> = array("days")

  fun addDays(records: List<DayRecord>) {
    val added = records.map {
      JSONObject().put("date", it.date).put("usageMs", it.usageMs).put("goalMinutes", it.goalMinutes)
        .put("met", it.met ?: JSONObject.NULL)
        .put("limitsKept", it.limitsKept).put("limitsBroken", it.limitsBroken)
    }
    write("days", JSONArray((days() + added).sortedBy { it.getString("date") }.takeLast(800)).toString())
  }

  /** The service is only needed while there is something to watch. */
  fun needsService(): Boolean = active != null || nudgeMinutes > 0 || limits.isNotEmpty()

  var lastError: String?
    get() = prefs.getString("lastError", null)
    set(value) = write("lastError", value)

  fun history(): List<JSONObject> = array("history")

  /** Sessions saved before accounts were recorded go to the first account seen. */
  fun claimHistory(account: String): Boolean {
    val all = history()
    val unowned = all.filter { !it.has("account") }
    unowned.forEach { it.put("account", account) }
    if (unowned.isNotEmpty()) write("history", JSONArray(all).toString())
    return unowned.isNotEmpty()
  }

  fun deleteHistory(account: String) =
    write("history", JSONArray(history().filterNot { !it.isNull("account") && it.getString("account") == account }).toString())

  fun addHistory(s: Session, endedAt: Long, completed: Boolean, focusedMs: Long) {
    val entry = toJson(s)
      .put("endedAt", endedAt)
      .put("completed", completed)
      .put("focusedMs", focusedMs)
    write("history", JSONArray((history() + entry).takeLast(1000)).toString())
  }

  /** A schedule the user ended early stays off until its current window is over. */
  fun skippedUntil(scheduleId: String): Long = prefs.getLong("skip_$scheduleId", 0)

  fun skip(scheduleId: String, until: Long) {
    prefs.edit().putLong("skip_$scheduleId", until).commit()
  }

  // commit(), not apply(): the process may be killed straight after a change.
  private fun write(key: String, value: String?) {
    prefs.edit().apply { if (value == null) remove(key) else putString(key, value) }.commit()
  }

  private fun array(key: String): List<JSONObject> {
    val json = runCatching { JSONArray(prefs.getString(key, "[]")) }.getOrDefault(JSONArray())
    return (0 until json.length()).map { json.getJSONObject(it) }
  }

  companion object {
    fun toJson(s: Session): JSONObject = JSONObject()
      .put("id", s.id).put("name", s.name).put("mode", s.mode.key)
      .put("packages", JSONArray(s.packages.toList())).put("beast", s.beast)
      .put("startedAt", s.startedAt).put("endsAt", s.endsAt)
      .put("startedElapsed", s.startedElapsed).put("bootCount", s.bootCount)
      .put("scheduleId", s.scheduleId).put("earnsXp", s.earnsXp)
      // Written even when signed out, to tell those sessions from older ones.
      .put("account", s.account ?: JSONObject.NULL)

    fun toJson(s: Schedule): JSONObject = JSONObject()
      .put("id", s.id).put("name", s.name).put("mode", s.mode.key)
      .put("packages", JSONArray(s.packages.toList())).put("beast", s.beast)
      .put("days", JSONArray(s.days.toList()))
      .put("startMinute", s.startMinute).put("endMinute", s.endMinute).put("enabled", s.enabled)

    private fun strings(a: JSONArray) = (0 until a.length()).map { a.getString(it) }.toSet()
    private fun ints(a: JSONArray) = (0 until a.length()).map { a.getInt(it) }.toSet()

    private fun sessionFrom(o: JSONObject) = Session(
      o.getString("id"), o.getString("name"), BlockMode.from(o.getString("mode")),
      strings(o.getJSONArray("packages")), o.getBoolean("beast"),
      o.getLong("startedAt"), o.getLong("endsAt"), o.getLong("startedElapsed"), o.getInt("bootCount"),
      if (o.has("scheduleId")) o.getString("scheduleId") else null,
      // Sessions begun before this rule existed keep their XP.
      o.optBoolean("earnsXp", true),
      if (o.isNull("account")) null else o.getString("account")
    )

    private fun scheduleFrom(o: JSONObject) = Schedule(
      o.getString("id"), o.getString("name"), BlockMode.from(o.getString("mode")),
      strings(o.getJSONArray("packages")), o.getBoolean("beast"), ints(o.getJSONArray("days")),
      o.getInt("startMinute"), o.getInt("endMinute"), o.getBoolean("enabled")
    )
  }
}
