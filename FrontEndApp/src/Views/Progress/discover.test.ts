import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { discoverBadges, discoverState, earnedDiscover } from './discover.ts';

const badge = (key: string) => {
    const found = discoverBadges.find((item) => item.key === key);
    assert.ok(found, key);
    return found;
};

test('the shelf lists all 14 badges in order with their art', () => {
    assert.deepEqual(discoverBadges.map((item) => item.key), [
        'verse_reader', 'appearance', 'split_screen', 'help', 'sermons', 'infographics', 'family_tree',
        'bible_questions', 'copy_verse', 'export_image', 'cross_references', 'strongs', 'share_verse',
        'sync_subscriber',
    ]);
    assert.equal(badge('strongs').art, 'discover/have_tried_strongs.webp');
    for (const item of discoverBadges) {
        const art = new URL(`../../assets/streak_badges/${item.art}`, import.meta.url);
        assert.ok(readFileSync(art).length > 0, item.art);
    }
});

test('a mobile-only badge keeps its phone marker, even once earned', () => {
    assert.deepEqual(discoverState(badge('share_verse'), new Set(['share_verse']), 'desktop'), {
        status: 'streakEarned',
        mobileOnly: true,
    });
    assert.deepEqual(discoverState(badge('export_image'), new Set(), 'web'), {
        status: 'streakLocked',
        mobileOnly: true,
    });
});

test('infographics can be earned on desktop but not on the web', () => {
    assert.equal(discoverState(badge('infographics'), new Set(), 'desktop').mobileOnly, false);
    assert.equal(discoverState(badge('infographics'), new Set(), 'web').mobileOnly, true);
});

test('features on every platform are never mobile-only', () => {
    for (const platform of ['desktop', 'web'] as const) {
        assert.deepEqual(discoverState(badge('strongs'), new Set(), platform), {
            status: 'streakLocked',
            mobileOnly: false,
        });
    }
});

test('the All view shows only earned badges, in shelf order', () => {
    assert.deepEqual(earnedDiscover(new Set(['strongs', 'help', 'retired_badge'])).map((item) => item.key), [
        'help', 'strongs',
    ]);
    assert.deepEqual(earnedDiscover(new Set()), []);
});

test('every Discover and new-badge string exists in all four languages', () => {
    const messages = readFileSync(new URL('../../util/Internationalization/index.ts', import.meta.url), 'utf8');
    const keys = [
        'achievementDiscoverShelf', 'achievementMobileOnly', 'achievementSignInToSave',
        'achievementNewBadge', 'achievementNewBadges', 'achievementBadgeOf', 'achievementNext', 'achievementDone',
        ...discoverBadges.flatMap((item) => [item.nameKey, item.hintKey]),
    ];
    for (const key of keys) {
        assert.equal(messages.split(`"${key}":`).length - 1, 4, key);
    }
});
