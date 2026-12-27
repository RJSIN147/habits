import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { blocker } from '../../modules/habits-blocker/src/HabitsBlockerModule';
import { friendly, server, syncGroupSession, syncSessions } from '@/utils/server';

export type Profile = { username: string; on_leaderboard: boolean };

export type Account =
  | { status: 'loading' | 'signedOut' }
  | { status: 'error'; message: string }
  | { status: 'needsName'; userId: string }
  | { status: 'ready'; userId: string; email?: string; profile: Profile };

export function useAccount(): { account: Account; reload: () => void } {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [account, setAccount] = useState<Account>({ status: 'loading' });
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    const { data } = server.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  const email = session?.user.email;
  useEffect(() => {
    if (session === undefined) return;
    let live = true;
    const load = async (): Promise<Account> => {
      if (!userId) return { status: 'signedOut' };
      const { data, error } = await server.from('profiles').select('username, on_leaderboard').maybeSingle();
      if (error) return { status: 'error', message: friendly(error.message) };
      return data ? { status: 'ready', userId, email, profile: data } : { status: 'needsName', userId };
    };
    load().then((next) => live && setAccount(next));
    return () => {
      live = false;
    };
    // Token refreshes replace `session`, but only a different person needs a reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session === undefined, userId, email, version]);

  return { account, reload };
}

/** Mounted once at the root: keeps the sign-in fresh and sends finished sessions. */
export function useServerSync() {
  useEffect(() => {
    const { data } = server.auth.onAuthStateChange((event, session) => {
      // An offline start can report no session, so only a real sign-out clears the account.
      if (session) blocker.setAccount(session.user.id).catch(() => {});
      else if (event === 'SIGNED_OUT') blocker.setAccount(null).catch(() => {});
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const sync = async () => {
      const { data } = await server.auth.getSession();
      // Offline, or no username yet. Unsent sessions stay queued for next time.
      if (!data.session) return;
      await syncGroupSession().catch(() => {});
      await syncSessions(data.session.user.id).catch(() => {});
    };
    const onApp = (state: string) => {
      if (state === 'active') {
        server.auth.startAutoRefresh();
        sync();
      } else {
        server.auth.stopAutoRefresh();
      }
    };
    onApp(AppState.currentState ?? 'active');
    const app = AppState.addEventListener('change', onApp);
    const change = blocker.addListener('onSessionChange', sync);
    return () => {
      app.remove();
      change.remove();
    };
  }, []);
}
