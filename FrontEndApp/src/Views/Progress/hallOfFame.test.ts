import assert from 'node:assert/strict';
import { test } from 'node:test';
import { medalFor, youState } from './hallOfFame.ts';

test('medals the top three only', () => {
    assert.deepEqual([1, 2, 3, 4, 50].map(medalFor), ['gold', 'silver', 'bronze', null, null]);
});

test('the You card is for guests, loading, ranked or not ranked yet', () => {
    assert.equal(youState(false, null), 'guest');
    assert.equal(youState(false, { rank: 3 }), 'guest');
    assert.equal(youState(true, null), 'loading');
    assert.equal(youState(true, { rank: 3 }), 'ranked');
    assert.equal(youState(true, { rank: null }), 'unranked');
});
