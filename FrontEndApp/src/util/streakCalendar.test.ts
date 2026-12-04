import assert from 'node:assert/strict';
import { test } from 'node:test';
import { earnedDates, streakStats } from './streakCalendar.ts';

test('uses calendar dates across daylight saving and preserves a completed milestone', () => {
    const days = ['2026-03-07', '2026-03-08', '2026-03-09', '2026-03-08'];
    assert.deepEqual(streakStats(days, '2026-03-10'), { current: 3, best: 3, doneToday: false });
    assert.deepEqual(streakStats(days, '2026-03-11'), { current: 0, best: 3, doneToday: false });
    assert.deepEqual(streakStats(days, '2026-03-08'), { current: 2, best: 3, doneToday: true });
});

test('recounts a historic run when another device fills a gap', () => {
    const days = ['2025-12-30', '2026-01-01', '2026-01-02'];
    assert.equal(streakStats(days, '2026-01-02').best, 2);
    assert.equal(streakStats([...days, '2025-12-31'], '2026-01-02').best, 4);
});

test('finds the earliest date a milestone was satisfied across a year boundary', () => {
    const days = ['2026-01-02', '2025-12-31', '2026-01-01', '2026-01-02', '2026-01-04', '2026-01-05', '2026-01-06'];
    assert.deepEqual([...earnedDates(days, new Set([3, 7]))], [[3, '2026-01-02']]);
});
