import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    applyRemote,
    clearUploaded,
    mergeGuest,
    parseRecords,
    recordBadge,
    type AchievementRecords,
} from './achievementRecords.ts';

const empty = (): AchievementRecords => ({ earned: {}, pending: {} });

test('recording a badge keeps it and queues it for upload', () => {
    const records = recordBadge(empty(), 'strongs', '2026-12-04T01:00:00.000Z', false);
    assert.deepEqual(records, {
        earned: { strongs: '2026-12-04T01:00:00.000Z' },
        pending: { strongs: '2026-12-04T01:00:00.000Z' },
    });
});

test('a guest badge is kept on the device and not queued', () => {
    const records = recordBadge(empty(), 'strongs', '2026-12-04T01:00:00.000Z', true);
    assert.deepEqual(records.pending, {});
    assert.ok(records.earned.strongs);
});

test('recording an earned badge again changes nothing', () => {
    const first = recordBadge(empty(), 'help', '2026-12-01T00:00:00.000Z', false);
    const uploaded = clearUploaded(first, [['help', '2026-12-01T00:00:00.000Z']]);
    const again = recordBadge(uploaded, 'help', '2026-12-04T00:00:00.000Z', false);
    assert.equal(again, uploaded);
});

test('guest badges join the account, earliest time wins, all queued', () => {
    const guest = { earned: { strongs: '2026-12-01T00:00:00.000Z', help: '2026-12-03T00:00:00.000Z' }, pending: {} };
    const account = { earned: { help: '2026-12-02T00:00:00.000Z' }, pending: {} };
    assert.deepEqual(mergeGuest(guest, account), {
        earned: { help: '2026-12-02T00:00:00.000Z', strongs: '2026-12-01T00:00:00.000Z' },
        pending: { help: '2026-12-02T00:00:00.000Z', strongs: '2026-12-01T00:00:00.000Z' },
    });
});

test('the server keeps an earlier time and adds badges from other devices', () => {
    const local = recordBadge(empty(), 'strongs', '2026-12-04T00:00:00.000Z', false);
    const merged = applyRemote(local, [
        { key: 'strongs', earned_at: '2026-12-01T00:00:00Z' },
        { key: 'share_verse', earned_at: '2026-11-30T00:00:00Z' },
    ]);
    assert.deepEqual(merged.earned, { strongs: '2026-12-01T00:00:00Z', share_verse: '2026-11-30T00:00:00Z' });
    const later = applyRemote(merged, [{ key: 'strongs', earned_at: '2026-12-09T00:00:00Z' }]);
    assert.equal(later.earned.strongs, '2026-12-01T00:00:00Z');
});

test('an upload clears only the entries it sent unchanged', () => {
    const records = { earned: {}, pending: { strongs: 'a', help: 'b' } };
    assert.deepEqual(clearUploaded(records, [['strongs', 'a'], ['help', 'old']]).pending, { help: 'b' });
});

test('unreadable storage starts empty', () => {
    assert.deepEqual(parseRecords(null), empty());
    assert.deepEqual(parseRecords('not json'), empty());
    assert.deepEqual(parseRecords('{"earned":[1]}'), empty());
    assert.deepEqual(parseRecords('{"earned":{"help":"t"}}'), { earned: { help: 't' }, pending: {} });
});
