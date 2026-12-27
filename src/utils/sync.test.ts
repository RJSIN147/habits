import assert from 'node:assert/strict';
import { test } from 'node:test';

import { pendingSessions, sessionsOf } from './sync.ts';

const now = 1_800_000_000_000;
const session = (id: string, extra = {}) => ({
  id, startedAt: now - 3_600_000, endedAt: now - 1_800_000, completed: true, beast: false, focusedMs: 1_800_000, ...extra,
});

test('only recent, finished, unsent sessions that earn XP are uploaded', () => {
  const list = [
    session('new'),
    session('sent'),
    session('quit', { completed: false }),
    session('unused-app', { earnsXp: false }),
    session('old', { startedAt: now - 8 * 86_400_000 }),
  ];
  assert.deepEqual(pendingSessions(list, new Set(['sent']), now).map((s) => s.id), ['new']);
});

test('each account sees only its own sessions, and signed-out ones stay separate', () => {
  const list = [session('mine', { account: 'me' }), session('theirs', { account: 'them' }), session('nobody', { account: null })];
  const ids = (account: string | null) => sessionsOf(list, account).map((s) => s.id);
  assert.deepEqual([ids('me'), ids('them'), ids(null), ids('new')], [['mine'], ['theirs'], ['nobody'], []]);
});

test('time spent on a break is reported', () => {
  assert.equal(pendingSessions([session('a', { focusedMs: 1_500_000 })], new Set(), now)[0].breakMs, 300_000);
});

test('uploads never include which apps were paused', () => {
  const full = { ...session('a', { beast: true }), packages: ['com.example.app'], name: 'Private name' };
  assert.deepEqual(Object.keys(pendingSessions([full], new Set(), now)[0]).sort(), ['breakMs', 'endedAt', 'id', 'locked', 'startedAt']);
});
