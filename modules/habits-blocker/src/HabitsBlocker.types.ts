export type BlockMode = 'chosen' | 'allExcept';

export type PermissionKind = 'usage' | 'overlay' | 'alarms' | 'notifications' | 'battery';

export type SessionOptions = {
  name: string;
  mode: BlockMode;
  packages: string[];
  beast: boolean;
  minutes: number;
  /** One break of this length. At most a third of the session. */
  breakMinutes: number;
};

export type Session = Omit<SessionOptions, 'minutes' | 'breakMinutes'> & {
  id: string;
  startedAt: number;
  endsAt: number;
  scheduleId?: string;
  /** Missing on sessions from before this rule, which keep their XP. */
  earnsXp?: boolean;
  /** Who was signed in when it started. Null means nobody. */
  account?: string | null;
  /** The break allowed, or how long it lasted if it was ended early. */
  breakMs?: number;
  /** 0 until the break is taken. */
  breakAt?: number;
};

export type ActiveSession = Session & { remainingMs: number; breakLeftMs: number };

export type FinishedSession = Session & { endedAt: number; completed: boolean; focusedMs: number };

export type Schedule = Omit<SessionOptions, 'minutes'> & {
  id: string;
  /** 1 is Sunday, 7 is Saturday. */
  days: number[];
  startMinute: number;
  endMinute: number;
  enabled: boolean;
};

export type BlockerState = {
  active: ActiveSession | null;
  schedules: Schedule[];
  limits: AppLimit[];
  /** The signed-in account, as the engine knows it. Correct offline too. */
  account: string | null;
  /** 0 means no goal. */
  goalMinutes: number;
  /** Apps whose time does not count toward the goal. */
  goalExcluded: string[];
  /** Notifications before schedules start and in the evening. */
  reminders: boolean;
  /** 0 means scroll reminders are off. */
  nudgeMinutes: number;
  lastError: string | null;
};

export type AppLimit = InstalledApp & {
  opensPerDay: number;
  minutesPerOpen: number;
  /** Above 0, the limit is total minutes a day and opens are not counted. */
  dailyMinutes: number;
  opensToday: number;
  brokenToday: boolean;
};

/** A finished day. `met` is null when there was no goal or no usage data. */
export type DayRecord = {
  date: string;
  usageMs: number;
  goalMinutes: number;
  met: boolean | null;
  limitsKept: number;
  limitsBroken: number;
};

export type InstalledApp = { packageName: string; label: string; icon: string | null };

export type AppUsage = InstalledApp & { ms: number };
