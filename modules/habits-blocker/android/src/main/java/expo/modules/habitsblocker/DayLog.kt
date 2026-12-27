package expo.modules.habitsblocker

import android.content.Context
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/** Turns Android's short-lived usage events into a permanent record of each finished day. */
object DayLog {
  fun key(time: Long): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(time))

  fun today(): String = key(System.currentTimeMillis())

  fun startOfDay(offset: Int): Long = Calendar.getInstance().apply {
    add(Calendar.DAY_OF_MONTH, offset)
    set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
  }.timeInMillis

  /** Use that counts toward the goal. */
  fun counted(c: Context, from: Long, to: Long): Long {
    val excluded = Store(c).goalExcluded
    return Apps.usage(c, from, to).filterKeys { it !in excluded }.values.sum()
  }

  fun streak(c: Context): Int =
    DayRules.streak(Store(c).days().map { if (it.isNull("met")) null else it.getBoolean("met") })

  @Synchronized
  fun update(c: Context) {
    if (!Permissions.hasUsage(c)) return
    val store = Store(c)
    val known = store.days().map { it.getString("date") }.toSet()
    // Android keeps detailed events for only about a week.
    val fresh = (6 downTo 1).mapNotNull { ago ->
      val from = startOfDay(-ago)
      val date = key(from)
      if (date in known) return@mapNotNull null
      val usage = Apps.usage(c, from, startOfDay(1 - ago))
      DayRules.record(
        date,
        usage.values.sum(),
        if (store.goalSince.isNotEmpty() && date >= store.goalSince) store.goalMinutes else 0,
        store.limits.filter { it.since <= date }.map { store.limitDay(date, it.pkg).broken },
        usage.filterKeys { it !in store.goalExcluded }.values.sum()
      )
    }
    if (fresh.isNotEmpty()) store.addDays(fresh)
  }
}
