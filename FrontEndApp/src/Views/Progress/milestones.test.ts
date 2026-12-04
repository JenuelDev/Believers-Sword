import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
    earnedMilestoneCount,
    milestoneStatus,
    milestones,
    earnedMilestones,
    type MilestoneCounts,
    type MilestoneSource,
} from './milestones.ts';

const statuses = (source: MilestoneSource, counts: MilestoneCounts) =>
    milestones.filter((milestone) => milestone.source === source).map((milestone) => milestoneStatus(milestone, counts));

test('the shelf lists every kind by ascending goal', () => {
    assert.deepEqual(milestones.map((milestone) => milestone.key), [
        'highlight_10', 'highlight_50', 'highlight_100',
        'notes_10', 'notes_20', 'notes_50', 'notes_100',
        'clip_notes_10', 'clip_notes_25', 'clip_notes_50', 'clip_notes_100',
        'bookmarks_10', 'bookmarks_50', 'bookmarks_100', 'bookmarks_200',
    ]);
    for (const milestone of milestones) {
        const art = new URL(`../../assets/streak_badges/${milestone.art}`, import.meta.url);
        assert.ok(readFileSync(art).length > 0, milestone.art);
    }
});

test('count 0 puts only the first goal in progress', () => {
    assert.deepEqual(statuses('highlights', { highlights: 0 }), ['achievementInProgress', 'streakLocked', 'streakLocked']);
    assert.equal(earnedMilestoneCount({ highlights: 0 }), 0);
});

test('a mid count earns lower goals and progresses the next', () => {
    assert.deepEqual(statuses('highlights', { highlights: 50 }), ['streakEarned', 'streakEarned', 'achievementInProgress']);
    assert.equal(earnedMilestoneCount({ highlights: 50 }), 2);
});

test('a count past every goal earns them all', () => {
    assert.deepEqual(statuses('highlights', { highlights: 500 }), ['streakEarned', 'streakEarned', 'streakEarned']);
    assert.equal(earnedMilestoneCount({ highlights: 500 }), 3);
});

test('a missing source counts as zero', () => {
    assert.deepEqual(statuses('bookmarks', {}), ['achievementInProgress', 'streakLocked', 'streakLocked', 'streakLocked']);
});

test('each kind progresses on its own count', () => {
    const counts = { highlights: 500, notes: 25 };
    assert.deepEqual(statuses('notes', counts), ['streakEarned', 'streakEarned', 'achievementInProgress', 'streakLocked']);
    assert.deepEqual(statuses('clipNotes', counts), ['achievementInProgress', 'streakLocked', 'streakLocked', 'streakLocked']);
    assert.equal(earnedMilestoneCount(counts), 5);
});

test('the All view shows only the goals already reached', () => {
    assert.deepEqual(earnedMilestones({ highlights: 50, notes: 10 }).map((milestone) => milestone.key), [
        'highlight_10', 'highlight_50', 'notes_10',
    ]);
    assert.deepEqual(earnedMilestones({}), []);
});

test('every milestone has copy in all four languages', () => {
    const messages = readFileSync(new URL('../../util/Internationalization/index.ts', import.meta.url), 'utf8');
    for (const key of new Set(milestones.flatMap((milestone) => [milestone.nameKey, milestone.descriptionKey]))) {
        assert.equal(messages.split(`"${key}":`).length - 1, 4, key);
    }
});
