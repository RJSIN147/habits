import type { DayRecord, FinishedSession } from '../../modules/habits-blocker/src/HabitsBlocker.types';

/** Every number that shapes rewards, in one place. */
export const RULES = {
  xpPerMinute: 1,
  lockedBonus: 1.5,
  dailyMinuteCap: 480,
  xpPerLevel: 500,
  freezeEvery: 7,
  maxFreezes: 2,
} as const;

type SessionInput = Pick<FinishedSession, 'startedAt' | 'completed' | 'focusedMs' | 'beast' | 'earnsXp'>;

export type Milestone = { id: string; title: string; detail: string; value: number; target: number };

export type Progress = {
  xp: number;
  level: number;
  xpIntoLevel: number;
  streak: number;
  bestStreak: number;
  freezes: number;
  focusMinutes: number;
  badges: Milestone[];
  quests: Milestone[];
};

export function dateKey(time: number): string {
  const d = new Date(time);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Midnight on the Monday of this week. */
export function weekStart(now: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** Days without data neither add to a streak nor break it. */
export function streaks(days: Pick<DayRecord, 'date' | 'met'>[]) {
  let streak = 0;
  let bestStreak = 0;
  let freezes = 0;
  for (const day of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    if (day.met === null) continue;
    if (day.met) {
      streak += 1;
      if (streak % RULES.freezeEvery === 0) freezes = Math.min(RULES.maxFreezes, freezes + 1);
    } else if (freezes > 0) {
      freezes -= 1;
    } else {
      streak = 0;
    }
    bestStreak = Math.max(bestStreak, streak);
  }
  return { streak, bestStreak, freezes };
}

/** The only source of XP. Goals build streaks, and limits are just a tool. */
export function sessionXp(sessions: SessionInput[]): number {
  const used = new Map<string, number>();
  let xp = 0;
  for (const s of [...sessions].sort((a, b) => a.startedAt - b.startedAt)) {
    if (!s.completed || s.earnsXp === false) continue;
    const key = dateKey(s.startedAt);
    const before = used.get(key) ?? 0;
    const minutes = Math.min(Math.round(s.focusedMs / 60_000), RULES.dailyMinuteCap - before);
    used.set(key, before + minutes);
    xp += Math.round(minutes * RULES.xpPerMinute * (s.beast ? RULES.lockedBonus : 1));
  }
  return xp;
}

export function computeProgress(sessions: SessionInput[], days: DayRecord[], now: number): Progress {
  const done = sessions.filter((s) => s.completed);
  const minutesOf = (list: SessionInput[]) => Math.round(list.reduce((sum, s) => sum + s.focusedMs, 0) / 60_000);
  const focusMinutes = minutesOf(done);
  const run = streaks(days);
  const xp = sessionXp(sessions);

  const monday = weekStart(now);
  const thisWeek = done.filter((s) => s.startedAt >= monday);
  const goalDays = days.filter((d) => d.met && d.date >= dateKey(monday)).length;
  const early = done.filter((s) => new Date(s.startedAt).getHours() < 8).length;
  const locked = done.filter((s) => s.beast).length;

  const m = (id: string, title: string, detail: string, value: number, target: number): Milestone => ({
    id, title, detail, value: Math.min(value, target), target,
  });
  return {
    xp,
    level: Math.floor(xp / RULES.xpPerLevel) + 1,
    xpIntoLevel: xp % RULES.xpPerLevel,
    ...run,
    focusMinutes,
    badges: [
      m('first', 'First pause', 'Finish a session', done.length, 1),
      m('locked', 'Key thrown away', 'Finish a Locked session', locked, 1),
      m('early', 'Quiet morning', 'Finish a session begun before 8 AM', early, 1),
      m('ten-hours', 'Ten hours back', 'Focus for 10 hours', Math.floor(focusMinutes / 60), 10),
      m('week', 'Steady week', 'Reach a 7-day streak', run.bestStreak, 7),
      m('fifty', 'Second nature', 'Finish 50 sessions', done.length, 50),
      m('month', 'New normal', 'Reach a 30-day streak', run.bestStreak, 30),
    ],
    quests: [
      m('sessions', 'Finish 5 sessions', 'sessions', thisWeek.length, 5),
      m('minutes', 'Focus for 5 hours', 'minutes', minutesOf(thisWeek), 300),
      m('goal', 'Meet your goal on 4 days', 'days', goalDays, 4),
    ],
  };
}

/** What finishing one session added, for the celebration page. */
export function rewardFor<S extends SessionInput & { id: string }>(sessions: S[], days: DayRecord[], id: string, now: number) {
  const after = computeProgress(sessions, days, now);
  const before = computeProgress(sessions.filter((s) => s.id !== id), days, now);
  const had = new Set(before.badges.filter((b) => b.value >= b.target).map((b) => b.id));
  return {
    before,
    after,
    xp: after.xp - before.xp,
    levelUp: after.level > before.level,
    badges: after.badges.filter((b) => b.value >= b.target && !had.has(b.id)),
  };
}
