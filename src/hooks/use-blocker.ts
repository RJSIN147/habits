import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import type { AppUsage, DayRecord, FinishedSession } from '../../modules/habits-blocker/src/HabitsBlocker.types';
import { blocker, getBlockerState, getDays, getSessionHistory } from '../../modules/habits-blocker/src/HabitsBlockerModule';
import { computeProgress } from '@/utils/progress';
import { sessionsOf } from '@/utils/sync';
import { getSelection, subscribeSelection, type Selection } from '@/utils/selection';

const read = () => ({
  ...getBlockerState(),
  permissions: blocker.getPermissions(),
  readAt: performance.now(),
});

/** Session, schedule and permission state. Refreshes on native changes and when the app reopens. */
export function useBlocker() {
  const [state, setState] = useState(read);
  useEffect(() => {
    const refresh = () => setState(read());
    const change = blocker.addListener('onSessionChange', refresh);
    const app = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => {
      change.remove();
      app.remove();
    };
  }, []);
  const ready = state.permissions.usage && state.permissions.overlay;
  return { ...state, ready, refresh: () => setState(read()) };
}

export const useSelection = () => useSyncExternalStore(subscribeSelection, getSelection);

/** Whether a session pausing these apps would earn XP. Null while checking. */
export function useEarnsXp({ mode, packages }: Selection): boolean | null {
  const [earns, setEarns] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => blocker.earnsXp(mode, packages).then((e) => live && setEarns(e), () => {});
    load();
    const app = AppState.addEventListener('change', (s) => s === 'active' && load());
    return () => {
      live = false;
      app.remove();
    };
  }, [mode, packages]);
  return earns;
}

export function useRemaining(remainingMs: number, readAt: number): number {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(performance.now()), 500);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, remainingMs - Math.max(0, now - readAt));
}

/** Today's usage by app. Null while loading or without usage access. */
export function useTodayUsage(enabled: boolean): AppUsage[] | null {
  const [usage, setUsage] = useState<AppUsage[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const load = () => {
      const midnight = new Date().setHours(0, 0, 0, 0);
      blocker.getUsage(midnight, Date.now()).then((u) => live && setUsage(u), () => {});
    };
    load();
    const app = AppState.addEventListener('change', (s) => s === 'active' && load());
    return () => {
      live = false;
      app.remove();
    };
  }, [enabled]);
  return enabled ? usage : null;
}

/** The phone's finished days, with the signed-in account's sessions and XP. Null while loading. */
export function useProgress() {
  const [data, setData] = useState<{
    days: DayRecord[];
    sessions: FinishedSession[];
    progress: ReturnType<typeof computeProgress>;
  } | null>(null);
  useEffect(() => {
    let live = true;
    const load = () =>
      getDays().then(
        (days) => {
          if (!live) return;
          const sessions = sessionsOf(getSessionHistory(), getBlockerState().account);
          setData({ days, sessions, progress: computeProgress(sessions, days, Date.now()) });
        },
        () => {}
      );
    load();
    const change = blocker.addListener('onSessionChange', load);
    const app = AppState.addEventListener('change', (s) => s === 'active' && load());
    return () => {
      live = false;
      change.remove();
      app.remove();
    };
  }, []);
  return data;
}
