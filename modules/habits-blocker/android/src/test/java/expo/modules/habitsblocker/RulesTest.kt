package expo.modules.habitsblocker

import java.util.Calendar
import java.util.TimeZone
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RulesTest {
  private val utc = TimeZone.getTimeZone("UTC")
  private val min = 60_000L

  private fun time(y: Int, mo: Int, d: Int, h: Int, m: Int, tz: TimeZone = utc): Long =
    Calendar.getInstance(tz).apply { clear(); set(y, mo - 1, d, h, m) }.timeInMillis

  private fun schedule(days: Set<Int>, start: Int, end: Int, enabled: Boolean = true) =
    Schedule("s", "Work", BlockMode.CHOSEN, setOf("a"), false, days, start, end, enabled)

  private fun session(beast: Boolean = false) = Session(
    "x", "Focus", BlockMode.CHOSEN, setOf("a"), beast,
    startedAt = 1_000_000, endsAt = 1_000_000 + 30 * min, startedElapsed = 5_000, bootCount = 3
  )

  // 28 Dec 2026 is a Monday.
  @Test fun windowIsActiveOnlyBetweenStartAndEnd() {
    val s = schedule(setOf(Calendar.MONDAY), 9 * 60, 17 * 60)
    assertNull(ScheduleMath.currentWindow(s, time(2026, 12, 28, 8, 59), utc))
    assertEquals(time(2026, 12, 28, 17, 0), ScheduleMath.currentWindow(s, time(2026, 12, 28, 9, 0), utc)?.end)
    assertNull(ScheduleMath.currentWindow(s, time(2026, 12, 28, 17, 0), utc))
    assertNull(ScheduleMath.currentWindow(s, time(2026, 12, 29, 10, 0), utc))
  }

  @Test fun overnightWindowContinuesIntoTheNextDay() {
    val s = schedule(setOf(Calendar.MONDAY), 22 * 60, 7 * 60)
    assertEquals(time(2026, 12, 29, 7, 0), ScheduleMath.currentWindow(s, time(2026, 12, 29, 6, 0), utc)?.end)
    assertNull(ScheduleMath.currentWindow(s, time(2026, 12, 28, 6, 0), utc))
  }

  @Test fun nextStartSkipsToTheFollowingWeek() {
    val s = schedule(setOf(Calendar.MONDAY), 9 * 60, 17 * 60)
    assertEquals(time(2026, 12, 28, 9, 0), ScheduleMath.nextStart(s, time(2026, 12, 27, 12, 0), utc))
    assertEquals(time(2027, 1, 4, 9, 0), ScheduleMath.nextStart(s, time(2026, 12, 28, 9, 0), utc))
  }

  @Test fun disabledOrDaylessScheduleNeverRuns() {
    val off = schedule(setOf(Calendar.MONDAY), 0, 60, enabled = false)
    assertNull(ScheduleMath.currentWindow(off, time(2026, 12, 28, 0, 30), utc))
    assertNull(ScheduleMath.nextStart(off, time(2026, 12, 27, 0, 0), utc))
    assertNull(ScheduleMath.nextStart(schedule(emptySet(), 0, 60), time(2026, 12, 27, 0, 0), utc))
  }

  @Test fun daylightSavingKeepsLocalStartTime() {
    val ny = TimeZone.getTimeZone("America/New_York")
    val s = schedule((1..7).toSet(), 9 * 60, 10 * 60)
    // Clocks go forward on 14 March 2027.
    assertEquals(time(2027, 3, 14, 9, 0, ny), ScheduleMath.nextStart(s, time(2027, 3, 13, 9, 0, ny), ny))
  }

  @Test fun changingTheClockDoesNotEndASession() {
    assertEquals(20 * min, session().remaining(99_000_000_000, 5_000 + 10 * min, 3))
  }

  @Test fun afterRebootTheWallClockIsUsed() {
    assertEquals(5 * min, session().remaining(1_000_000 + 25 * min, 100, 4))
    assertEquals(0L, session().remaining(1_000_000 + 40 * min, 100, 4))
    // A clock set backwards cannot make a block longer than planned.
    assertEquals(30 * min, session().remaining(0, 100, 4))
  }

  @Test fun essentialAppsAreNeverBlocked() {
    val essential = setOf("phone")
    assertFalse(BlockPolicy.isBlocked("phone", BlockMode.CHOSEN, setOf("phone"), essential))
    assertFalse(BlockPolicy.isBlocked("phone", BlockMode.ALL_EXCEPT, emptySet(), essential))
    assertTrue(BlockPolicy.isBlocked("social", BlockMode.CHOSEN, setOf("social"), essential))
    assertFalse(BlockPolicy.isBlocked("maps", BlockMode.CHOSEN, setOf("social"), essential))
    assertTrue(BlockPolicy.isBlocked("social", BlockMode.ALL_EXCEPT, setOf("maps"), essential))
    assertFalse(BlockPolicy.isBlocked("maps", BlockMode.ALL_EXCEPT, setOf("maps"), essential))
  }

  @Test fun trackerFollowsSwitchesSplitScreenAndHome() {
    val t = ForegroundTracker()
    val home = setOf("launcher")
    fun on(p: String, c: String = "m") = t.apply(AppEvent(0, AppEventKind.RESUMED, p, c), home)
    fun off(p: String, c: String = "m") = t.apply(AppEvent(0, AppEventKind.PAUSED, p, c), home)
    on("a"); assertEquals(listOf("a"), t.packages())
    // The next activity of the same app opens before the first one reports leaving.
    off("a"); on("a", "detail"); assertEquals(listOf("a"), t.packages())
    on("b"); assertEquals(listOf("b", "a"), t.packages())
    on("launcher"); assertEquals(listOf("launcher"), t.packages())
    t.apply(AppEvent(0, AppEventKind.SCREEN_OFF), home); assertTrue(t.packages().isEmpty())
  }

  @Test fun limitsCountOpensAndExpire() {
    val limit = Limit("a", opensPerDay = 2, minutesPerOpen = 5, since = "2026-12-27")
    var day = LimitDay()
    assertFalse(LimitRules.isOpen(limit, day, 0))
    day = LimitRules.open(limit, day, 1_000)
    assertTrue(LimitRules.isOpen(limit, day, 1_000 + 5 * min - 1))
    assertFalse(LimitRules.isOpen(limit, day, 1_000 + 5 * min))
    assertEquals(1, LimitRules.opensLeft(limit, day))
    day = LimitRules.open(limit, day, 10 * min)
    assertEquals(0, LimitRules.opensLeft(limit, day)); assertFalse(day.broken)
    day = LimitRules.open(limit, day, 20 * min)
    assertEquals(0, LimitRules.opensLeft(limit, day)); assertTrue(day.broken)
    // Setting the clock back an hour does not keep the app open.
    assertFalse(LimitRules.isOpen(limit, day, 20 * min - 60 * min))
  }

  @Test fun onlyPausingAnAppYouReallyUseEarnsXp() {
    val hour = 60 * 60_000L
    val week = mapOf("used" to hour, "rare" to hour - 1, "phone" to 9 * hour)
    fun earns(mode: BlockMode, vararg pkgs: String) = XpRules.earns(week, mode, pkgs.toSet(), setOf("phone"))
    assertTrue(earns(BlockMode.CHOSEN, "used", "never"))
    assertFalse(earns(BlockMode.CHOSEN, "rare", "never"))
    assertFalse(earns(BlockMode.CHOSEN, "phone"))
    assertTrue(earns(BlockMode.ALL_EXCEPT, "rare"))
    assertFalse(earns(BlockMode.ALL_EXCEPT, "used"))
  }

  @Test fun leavingAnAppEndsItsOpen() {
    val v = VisitTracker()
    assertEquals(LimitStep.NONE, v.update("a", inFront = true, isOpen = true, now = 0))
    // A quick trip away is forgiven, and the clock starts again next time.
    assertEquals(LimitStep.NONE, v.update("a", inFront = false, isOpen = true, now = 1_000))
    assertEquals(LimitStep.NONE, v.update("a", inFront = true, isOpen = true, now = 9_000))
    assertEquals(LimitStep.NONE, v.update("a", inFront = false, isOpen = true, now = 20_000))
    assertEquals(LimitStep.END_OPEN, v.update("a", inFront = false, isOpen = true, now = 30_000))
    // Coming back afterwards is a new visit, not time running out.
    assertEquals(LimitStep.NONE, v.update("a", inFront = true, isOpen = false, now = 31_000))
  }

  @Test fun timeUpIsReportedOnceAndOnlyWhileVisiting() {
    val v = VisitTracker()
    v.update("a", inFront = true, isOpen = true, now = 0)
    assertEquals(LimitStep.TIME_UP, v.update("a", inFront = true, isOpen = false, now = 60_000))
    assertEquals(LimitStep.NONE, v.update("a", inFront = true, isOpen = false, now = 60_400))
  }

  @Test fun aLongScreenOffEndsAnOpen() {
    val v = VisitTracker()
    v.update("a", inFront = true, isOpen = true, now = 0)
    v.screenOff(1_000)
    assertEquals(LimitStep.END_OPEN, v.update("a", inFront = true, isOpen = true, now = 11_000))
    v.update("a", inFront = true, isOpen = true, now = 20_000)
    v.screenOff(21_000)
    assertEquals(LimitStep.NONE, v.update("a", inFront = true, isOpen = true, now = 24_000))
  }

  @Test fun dayRecordNeedsAGoalAndData() {
    assertEquals(true, DayRules.record("d", 60 * min, 60, emptyList()).met)
    assertEquals(false, DayRules.record("d", 60 * min + 1, 60, emptyList()).met)
    assertNull(DayRules.record("d", 60 * min, 0, emptyList()).met)
    assertNull(DayRules.record("d", 0, 60, emptyList()).met)
    val r = DayRules.record("d", 1, 60, listOf(true, false, false))
    assertEquals(2, r.limitsKept); assertEquals(1, r.limitsBroken)
  }

  @Test fun usageTotalsHandleOverlapScreenOffAndRangeEdges() {
    val e = listOf(
      AppEvent(50, AppEventKind.RESUMED, "a", "1"),
      AppEvent(200, AppEventKind.RESUMED, "a", "2"),
      AppEvent(210, AppEventKind.PAUSED, "a", "1"),
      AppEvent(300, AppEventKind.PAUSED, "a", "2"),
      AppEvent(400, AppEventKind.RESUMED, "b", "1"),
      AppEvent(450, AppEventKind.SCREEN_OFF),
      AppEvent(900, AppEventKind.RESUMED, "a", "1")
    )
    assertEquals(mapOf("a" to 300L, "b" to 50L), UsageMath.totals(e, 100, 1000))
  }
}
