import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canCelebrate, isLast, snapshotUnseen, stepLabel } from './newBadgeSteps.ts';

test('the counter shows only for several badges, counting from one', () => {
    assert.equal(stepLabel(0, 1), null);
    assert.deepEqual(stepLabel(0, 3), { index: 1, total: 3 });
    assert.deepEqual(stepLabel(2, 3), { index: 3, total: 3 });
});

test('the last step shows Done', () => {
    assert.equal(isLast(0, 3), false);
    assert.equal(isLast(1, 3), false);
    assert.equal(isLast(2, 3), true);
    assert.equal(isLast(0, 1), true);
});

test('a badge earned while the dialog is open is not in its snapshot', () => {
    const live = ['streak_app_open_7'];
    const snapshot = snapshotUnseen(live);
    live.push('discover_help');
    assert.deepEqual(snapshot, ['streak_app_open_7']);
});

test('the dialog opens only on the page itself, one at a time', () => {
    const base = { unseen: 2, missionOpen: false, popup: false, showing: false };
    assert.equal(canCelebrate(base), true);
    assert.equal(canCelebrate({ ...base, unseen: 0 }), false);
    assert.equal(canCelebrate({ ...base, missionOpen: true }), false);
    assert.equal(canCelebrate({ ...base, popup: true }), false);
    assert.equal(canCelebrate({ ...base, showing: true }), false);
});
