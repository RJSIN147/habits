import { createClient } from '@supabase/supabase-js';
import Storage from 'expo-sqlite/kv-store';

import { blocker, getBlockerState, getSessionHistory } from '../../modules/habits-blocker/src/HabitsBlockerModule';
import { SERVER_KEY, SERVER_URL } from '@/constants/server';
import { pendingSessions, sessionsOf } from '@/utils/sync';

export const SIGN_IN_LINK = 'habits://sign-in';

export const server = createClient(SERVER_URL, SERVER_KEY, {
  auth: {
    storage: Storage,
    // With PKCE, a sign-in can only be finished on the phone that began it.
    flowType: 'pkce',
    detectSessionInUrl: false,
  },
});

export type Rank = { place: number; user_id: string; username: string; xp: number; is_me: boolean };
export type Group = { id: string; name: string; invite_code: string; is_owner: boolean; members: number };

/** Calls a database function and throws a readable error if it fails. */
export async function call<T = void>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await server.rpc(name, args);
  if (error) throw new Error(friendly(error.message));
  return data as T;
}

export function friendly(message: string): string {
  if (/network|fetch/i.test(message)) return 'Could not reach the server. Check your connection and try again.';
  if (/schema cache|does not exist/i.test(message)) return 'The server has not been set up yet.';
  if (/provider is not enabled/i.test(message)) return 'Google sign-in is not set up on this server yet.';
  if (/rate limit|security purposes/i.test(message)) return 'Too many tries. Wait a while and try again.';
  if (/expired|invalid|code verifier/i.test(message)) return 'Sign-in did not finish. Go back and try again.';
  return message;
}

const settledKey = (user: string) => `settled-sessions-${user}`;
let syncing: Promise<void> | null = null;

/** Sends finished sessions: times and whether they were Locked, never which apps were paused. */
export function syncSessions(user: string): Promise<void> {
  syncing ??= send(user).finally(() => {
    syncing = null;
  });
  return syncing;
}

const restored = new Set<string>();

/** Brings back sessions done on another phone, once each time the app runs. */
async function restore(user: string) {
  if (restored.has(user)) return;
  const sessions = await call<unknown[]>('my_sessions');
  await blocker.importSessions(user, JSON.stringify(sessions));
  restored.add(user);
}

const GROUP_KEY = 'group-session';

/** Remembers which group session this phone's running session belongs to. */
export const rememberGroupSession = (id: string, leftMs: number) =>
  Storage.setItemSync(GROUP_KEY, JSON.stringify({ id, endsAt: Date.now() + leftMs }));

/** Tells the group if someone ended their session early. */
export async function syncGroupSession() {
  const saved = Storage.getItemSync(GROUP_KEY);
  if (!saved || getBlockerState().active) return;
  const { id, endsAt } = JSON.parse(saved) as { id: string; endsAt: number };
  if (Date.now() < endsAt - 5_000) await call('leave_group_session', { target: id });
  Storage.removeItemSync(GROUP_KEY);
}

async function send(user: string) {
  // An older server without this function should not stop uploads.
  await restore(user).catch(() => {});
  const saved = Storage.getItemSync(settledKey(user));
  const settled = new Set<string>(saved ? JSON.parse(saved) : []);
  const items = pendingSessions(sessionsOf(getSessionHistory(), user), settled, Date.now());
  if (items.length === 0) return;
  const done = await call<string[]>('submit_sessions', { items });
  Storage.setItemSync(settledKey(user), JSON.stringify([...settled, ...done].slice(-500)));
}
