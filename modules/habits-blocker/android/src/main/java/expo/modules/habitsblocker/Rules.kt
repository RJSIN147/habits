package expo.modules.habitsblocker

import java.util.Calendar
import java.util.TimeZone

/** Pure rules with no Android dependencies, so they can be unit tested on the JVM. */

enum class BlockMode(val key: String) {
  CHOSEN("chosen"),
  ALL_EXCEPT("allExcept");

  companion object {
    fun from(key: String?) = entries.firstOrNull { it.key == key } ?: CHOSEN
  }
}

data class Session(
  val id: String,
  val name: String,
  val mode: BlockMode,
  val packages: Set<String>,
  val beast: Boolean,
  val startedAt: Long,
  val endsAt: Long,
  /** Monotonic clock at start, so changing the phone's time cannot end a session. */
  val startedElapsed: Long,
  val bootCount: Int,
  val scheduleId: String? = null,
  val earnsXp: Boolean = false,
  /** Who was signed in when it started, or null. Later sign-ins never change it. */
  val account: String? = null
) {
  fun remaining(wallNow: Long, elapsedNow: Long, currentBoot: Int): Long {
    val left = if (currentBoot == bootCount && elapsedNow >= startedElapsed) {
      (endsAt - startedAt) - (elapsedNow - startedElapsed)
    } else {
      // The monotonic clock restarts at boot, so the wall clock is all we have.
      minOf(endsAt - wallNow, endsAt - startedAt)
    }
    return left.coerceAtLeast(0)
  }
}

data class Schedule(
  val id: String,
  val name: String,
  val mode: BlockMode,
  val packages: Set<String>,
  val beast: Boolean,
  /** Calendar.SUNDAY (1) to Calendar.SATURDAY (7): the days on which it starts. */
  val days: Set<Int>,
  val startMinute: Int,
  val endMinute: Int,
  val enabled: Boolean
)

data class Window(val start: Long, val end: Long)

object ScheduleMath {
  /** The window starting [dayOffset] days from today, or null if that day is not selected. */
  private fun window(s: Schedule, now: Long, dayOffset: Int, tz: TimeZone): Window? {
    val day = Calendar.getInstance(tz).apply {
      timeInMillis = now
      add(Calendar.DAY_OF_MONTH, dayOffset)
    }
    if (day.get(Calendar.DAY_OF_WEEK) !in s.days) return null
    val start = at(day, s.startMinute, 0)
    // An end at or before the start means the window runs past midnight.
    val end = at(day, s.endMinute, if (s.endMinute <= s.startMinute) 1 else 0)
    return if (end > start) Window(start, end) else null
  }

  private fun at(day: Calendar, minute: Int, plusDays: Int): Long =
    (day.clone() as Calendar).apply {
      add(Calendar.DAY_OF_MONTH, plusDays)
      set(Calendar.HOUR_OF_DAY, minute / 60)
      set(Calendar.MINUTE, minute % 60)
      set(Calendar.SECOND, 0)
      set(Calendar.MILLISECOND, 0)
    }.timeInMillis

  fun currentWindow(s: Schedule, now: Long, tz: TimeZone = TimeZone.getDefault()): Window? {
    if (!s.enabled) return null
    return listOf(-1, 0)
      .mapNotNull { window(s, now, it, tz) }
      .lastOrNull { now >= it.start && now < it.end }
  }

  fun nextStart(s: Schedule, now: Long, tz: TimeZone = TimeZone.getDefault()): Long? {
    if (!s.enabled) return null
    return (0..7).firstNotNullOfOrNull { offset ->
      window(s, now, offset, tz)?.start?.takeIf { it > now }
    }
  }
}

object BlockPolicy {
  /** [essential] apps (phone, launcher, settings) stay open whatever the user picked. */
  fun isBlocked(pkg: String, mode: BlockMode, packages: Set<String>, essential: Set<String>): Boolean {
    if (pkg in essential) return false
    return when (mode) {
      BlockMode.CHOSEN -> pkg in packages
      BlockMode.ALL_EXCEPT -> pkg !in packages
    }
  }
}

object XpRules {
  /** Pausing an app nobody opens is no effort, so it earns nothing. */
  const val REAL_USE_MS = 60 * 60_000L

  /** True if at least one paused app was used for an hour or more in the past week. */
  fun earns(weekUsage: Map<String, Long>, mode: BlockMode, packages: Set<String>, essential: Set<String>): Boolean =
    weekUsage.any { (pkg, ms) -> ms >= REAL_USE_MS && BlockPolicy.isBlocked(pkg, mode, packages, essential) }
}

enum class AppEventKind { RESUMED, PAUSED, SCREEN_OFF, SHUTDOWN }

data class AppEvent(val time: Long, val kind: AppEventKind, val pkg: String = "", val cls: String = "")

/** Tracks which activities are in front. Split screen can have more than one. */
class ForegroundTracker {
  private val resumed = LinkedHashSet<Pair<String, String>>()

  fun apply(e: AppEvent, launchers: Set<String>) {
    when (e.kind) {
      AppEventKind.RESUMED -> {
        // Reaching the home screen clears anything left over from an app that crashed.
        if (e.pkg in launchers) resumed.clear()
        resumed.remove(e.pkg to e.cls)
        resumed.add(e.pkg to e.cls)
      }
      AppEventKind.PAUSED -> resumed.remove(e.pkg to e.cls)
      AppEventKind.SCREEN_OFF, AppEventKind.SHUTDOWN -> resumed.clear()
    }
  }

  fun packages(): List<String> = resumed.map { it.first }.distinct().reversed()
}

object UsageMath {
  /** Foreground milliseconds per package. Overlapping activities of one app count once. */
  fun totals(events: List<AppEvent>, from: Long, to: Long): Map<String, Long> {
    val open = HashMap<String, HashSet<String>>()
    val since = HashMap<String, Long>()
    val totals = HashMap<String, Long>()
    fun close(pkg: String, time: Long) {
      val start = since.remove(pkg) ?: return
      totals[pkg] = (totals[pkg] ?: 0L) + (minOf(time, to) - maxOf(start, from)).coerceAtLeast(0)
    }
    for (e in events) {
      when (e.kind) {
        AppEventKind.RESUMED -> {
          open.getOrPut(e.pkg) { HashSet() }.add(e.cls)
          since.putIfAbsent(e.pkg, e.time)
        }
        AppEventKind.PAUSED -> {
          val classes = open[e.pkg] ?: continue
          classes.remove(e.cls)
          if (classes.isEmpty()) close(e.pkg, e.time)
        }
        AppEventKind.SCREEN_OFF, AppEventKind.SHUTDOWN -> {
          since.keys.toList().forEach { close(it, e.time) }
          open.clear()
        }
      }
    }
    since.keys.toList().forEach { close(it, to) }
    return totals.filterValues { it > 0 }
  }
}

/** A cap on how often an app may be opened each day, and for how long each time. */
data class Limit(val pkg: String, val opensPerDay: Int, val minutesPerOpen: Int, val since: String)

data class LimitDay(val opens: Int = 0, val openUntil: Long = 0, val broken: Boolean = false)

/** What to do about one limited app right now. */
enum class LimitStep { NONE, END_OPEN, TIME_UP }

/** Follows visits to limited apps, so leaving ends an open and running out of time is noticed. */
class VisitTracker {
  private val leftAt = HashMap<String, Long>()
  private val visiting = HashSet<String>()

  fun update(pkg: String, inFront: Boolean, isOpen: Boolean, now: Long): LimitStep {
    if (!isOpen) {
      leftAt.remove(pkg)
      val wasVisiting = visiting.remove(pkg)
      return if (inFront && wasVisiting) LimitStep.TIME_UP else LimitStep.NONE
    }
    val left = leftAt[pkg]
    if (left != null && now - left >= AWAY_MS) {
      leftAt.remove(pkg)
      visiting.remove(pkg)
      return LimitStep.END_OPEN
    }
    if (inFront) {
      leftAt.remove(pkg)
      visiting.add(pkg)
    } else {
      leftAt.putIfAbsent(pkg, now)
      visiting.remove(pkg)
    }
    return LimitStep.NONE
  }

  /** The screen went off. Every app being visited counts as left from now. */
  fun screenOff(now: Long) {
    visiting.forEach { leftAt.putIfAbsent(it, now) }
    visiting.clear()
  }

  companion object {
    /** Shorter trips away, such as replying to a message, stay part of the same open. */
    const val AWAY_MS = 10_000L
  }
}

object LimitRules {
  fun isOpen(limit: Limit, day: LimitDay, now: Long): Boolean =
    // The second check stops a clock set backwards from stretching an open.
    now < day.openUntil && day.openUntil - now <= limit.minutesPerOpen * 60_000L

  fun opensLeft(limit: Limit, day: LimitDay): Int = (limit.opensPerDay - day.opens).coerceAtLeast(0)

  fun open(limit: Limit, day: LimitDay, now: Long): LimitDay = LimitDay(
    opens = day.opens + 1,
    openUntil = now + limit.minutesPerOpen * 60_000L,
    broken = day.broken || opensLeft(limit, day) == 0
  )
}

/** One finished day. [met] is null when there was no goal or no usage data. */
data class DayRecord(
  val date: String, val usageMs: Long, val goalMinutes: Int, val met: Boolean?,
  val limitsKept: Int, val limitsBroken: Int
)

object DayRules {
  fun record(date: String, usageMs: Long, goalMinutes: Int, limitsBroken: List<Boolean>) = DayRecord(
    date, usageMs, goalMinutes,
    // No usage at all means the permission was off, not a perfect day.
    met = if (goalMinutes > 0 && usageMs > 0) usageMs <= goalMinutes * 60_000L else null,
    limitsKept = limitsBroken.count { !it },
    limitsBroken = limitsBroken.count { it }
  )
}
