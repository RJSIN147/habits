import type { FinishedSession } from '../../modules/habits-blocker/src/HabitsBlocker.types';

const WEEK = 7 * 24 * 60 * 60_000;

/** Sessions started while this account was signed in, or while nobody was if it is null. */
export function sessionsOf<T extends Pick<FinishedSession, 'account'>>(history: T[], account: string | null): T[] {
  return history.filter((s) => (s.account ?? null) === account);
}

export type SessionUpload = { id: string; startedAt: number; endedAt: number; locked: boolean; breakMs: number };

/** Finished sessions from the last week that earn XP and that the server has not dealt with yet. */
export function pendingSessions(
  history: Pick<FinishedSession, 'id' | 'startedAt' | 'endedAt' | 'completed' | 'beast' | 'earnsXp' | 'focusedMs'>[],
  settled: ReadonlySet<string>,
  now: number
): SessionUpload[] {
  return history
    .filter((s) => s.completed && s.earnsXp !== false && s.startedAt > now - WEEK && !settled.has(s.id))
    .slice(0, 100)
    .map((s) => ({ id: s.id, startedAt: s.startedAt, endedAt: s.endedAt, locked: s.beast,
      breakMs: Math.max(0, s.endedAt - s.startedAt - s.focusedMs),
    }));
}
