import assert from 'node:assert/strict';
import { test } from 'node:test';
import { previewBadges } from './badgeRow.ts';

test('the All row keeps the two latest earned badges and the next', () => {
    const badges = [3, 7, 14, 21, 30];
    assert.deepEqual(previewBadges(badges, 0), [3, 7, 14]);
    assert.deepEqual(previewBadges(badges, 2), [3, 7, 14]);
    assert.deepEqual(previewBadges(badges, 3), [7, 14, 21]);
    assert.deepEqual(previewBadges(badges, 5), [14, 21, 30]);
    assert.deepEqual(previewBadges([3, 7], 1), [3, 7]);
});
