import assert from 'node:assert/strict';
import { test } from 'node:test';
import { maskedName, medalFor, youState } from './hallOfFame.ts';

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

test('board names keep only the first and last characters of the first word', () => {
    assert.equal(maskedName('Jenuel'), 'J***l');
    assert.equal(maskedName('Maria C.'), 'M***a');
    assert.equal(maskedName('  Ana   Lopez '), 'A***a');
    assert.equal(maskedName('Al'), 'A***');
    assert.equal(maskedName('김민수'), '김***');
    assert.equal(maskedName('さくら'), 'さ***');
    assert.equal(maskedName('Ana👨‍👩‍👧'), 'A***👨‍👩‍👧');
});

test('a name the server already masked is left alone', () => {
    assert.equal(maskedName('J***l'), 'J***l');
    assert.equal(maskedName('김**'), '김**');
});
