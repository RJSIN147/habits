import assert from 'node:assert/strict';
import { test } from 'node:test';

import { pendingSessions } from './sync.ts';

const now = 1_800_000_000_000;
const session = (id: string, extra = {}) => ({
  id, startedAt: now - 3_600_000, endedAt: now - 1_800_000, completed: true, beast: false, ...extra,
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

test('uploads never include which apps were paused', () => {
  const full = { ...session('a', { beast: true }), packages: ['com.example.app'], name: 'Private name' };
  assert.deepEqual(Object.keys(pendingSessions([full], new Set(), now)[0]).sort(), ['endedAt', 'id', 'locked', 'startedAt']);
});
