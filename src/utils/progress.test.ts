import assert from 'node:assert/strict';
import { test } from 'node:test';

import { computeProgress, dateKey, rewardFor, sessionXp, streaks, weekStart } from './progress.ts';

const at = (d: number, h = 12) => new Date(2026, 11, d, h).getTime();
const session = (d: number, minutes: number, extra = {}) => ({
  startedAt: at(d), completed: true, focusedMs: minutes * 60_000, beast: false, ...extra,
});
const run = (marks: string) =>
  [...marks].map((c, i) => ({
    date: `2026-01-${String(i + 1).padStart(2, '0')}`,
    met: c === '+' ? true : c === '-' ? false : null,
  }));

test('finished sessions earn a point a minute, and ended ones earn nothing', () => {
  assert.equal(sessionXp([session(1, 25), session(1, 25, { completed: false })]), 25);
  assert.equal(sessionXp([session(1, 30, { beast: true })]), 45);
});

test('a session that pauses no app you really use earns nothing', () => {
  assert.equal(sessionXp([session(1, 25, { earnsXp: false }), session(1, 25, { earnsXp: true })]), 25);
});

test('the daily cap applies to each day separately', () => {
  assert.equal(sessionXp([session(1, 400), session(1, 400), session(2, 60)]), 540);
});

test('a missed day resets the streak and a day without data does not', () => {
  assert.deepEqual(streaks(run('++-+')), { streak: 1, bestStreak: 2, freezes: 0 });
  assert.equal(streaks(run('++?+')).streak, 3);
});

test('a full week earns a freeze, which saves one miss', () => {
  assert.deepEqual(streaks(run('+++++++')), { streak: 7, bestStreak: 7, freezes: 1 });
  assert.deepEqual(streaks(run('+++++++-+')), { streak: 8, bestStreak: 8, freezes: 0 });
  assert.equal(streaks(run('+++++++--')).streak, 0);
  assert.equal(streaks(run('+'.repeat(28))).freezes, 2);
});

test('weeks start on Monday, also when today is Sunday', () => {
  assert.equal(dateKey(weekStart(at(27))), '2026-12-21');
  assert.equal(dateKey(weekStart(at(28))), '2026-12-28');
});

test('goals and limits earn no XP, and quests count this week only', () => {
  const day = (date: string, met: boolean) => ({
    date, met, usageMs: 1, goalMinutes: 60, limitsKept: 2, limitsBroken: 0,
  });
  const p = computeProgress([session(20, 500), session(22, 30)], [day('2026-12-20', true), day('2026-12-22', true)], at(27));
  assert.equal(p.xp, 480 + 30);
  assert.equal(p.level, 2);
  assert.equal(p.xpIntoLevel, 10);
  assert.deepEqual(p.quests.map((q) => q.value), [1, 30, 1]);
  assert.equal(p.badges.find((b) => b.id === 'first')?.value, 1);
});

test('the celebration counts only what the latest session added', () => {
  const list = [
    ...Array.from({ length: 4 }, (_, i) => ({ id: String(i), ...session(i + 1, 120) })),
    { id: 'last', ...session(5, 30, { beast: true }) },
  ];
  const reward = rewardFor(list, [], 'last', at(5));
  assert.equal(reward.xp, 45);
  assert.equal(reward.levelUp, true);
  assert.deepEqual(reward.badges.map((b) => b.id), ['locked']);
  assert.deepEqual(rewardFor(list, [], '0', at(5)).badges, []);
});
