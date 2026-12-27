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
      DayRules.record(
        date,
        Apps.usage(c, from, startOfDay(1 - ago)).values.sum(),
        if (store.goalSince.isNotEmpty() && date >= store.goalSince) store.goalMinutes else 0,
        store.limits.filter { it.since <= date }.map { store.limitDay(date, it.pkg).broken }
      )
    }
    if (fresh.isNotEmpty()) store.addDays(fresh)
  }
}
