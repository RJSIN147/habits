export type BlockMode = 'chosen' | 'allExcept';

export type PermissionKind = 'usage' | 'overlay' | 'alarms' | 'notifications' | 'battery';

export type SessionOptions = {
  name: string;
  mode: BlockMode;
  packages: string[];
  beast: boolean;
  minutes: number;
};

export type Session = Omit<SessionOptions, 'minutes'> & {
  id: string;
  startedAt: number;
  endsAt: number;
  scheduleId?: string;
  /** Missing on sessions from before this rule, which keep their XP. */
  earnsXp?: boolean;
  /** Who was signed in when it started. Null means nobody. */
  account?: string | null;
};

export type ActiveSession = Session & { remainingMs: number };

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
  /** 0 means reminders are off. */
  nudgeMinutes: number;
  lastError: string | null;
};

export type AppLimit = InstalledApp & {
  opensPerDay: number;
  minutesPerOpen: number;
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
