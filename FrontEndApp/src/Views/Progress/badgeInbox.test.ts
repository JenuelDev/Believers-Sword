import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { discoverBadges } from './discover.ts';
import { milestones } from './milestones.ts';

// badgeInbox.ts imports its siblings without an extension, as Vite and vue-tsc need; let node find
// them. Registered before the dynamic import below, since static imports are linked first.
registerHooks({
    resolve(specifier, context, nextResolve) {
        if (/^\.\.?\//.test(specifier) && !/\.[cm]?[jt]s$/.test(specifier)) {
            try {
                return nextResolve(`${specifier}.ts`, context);
            } catch {
                // Not a TS sibling: resolve as written.
            }
        }
        return nextResolve(specifier, context);
    },
});
const {
    TRACKING_STARTED,
    baselineKeys,
    discoverBadgeKey,
    earnedBadges,
    milestoneBadgeKey,
    streakBadgeKey,
    unseenBadges,
} = await import('./badgeInbox.ts');

const catalog = JSON.parse(
    readFileSync(new URL('../../assets/streak_badges/milestones.json', import.meta.url), 'utf8'),
) as Record<string, { days: number; art: string }[]>;

/** Missions as the inbox builds them: each kind with the badges its best run has earned. */
const earnedUpTo = (kind: 'app_open' | 'prayer' | 'devotion', best: number) => ({
    kind,
    earned: catalog[kind].filter((badge) => badge.days <= best),
});

const sample = () => earnedBadges(
    [earnedUpTo('app_open', 7), earnedUpTo('prayer', 3), earnedUpTo('devotion', 0)],
    { highlights: 10 },
    new Set(['strongs', 'help', 'gone']),
);

test('badge keys follow the shared format', () => {
    assert.equal(streakBadgeKey('prayer', 7), 'streak_prayer_7');
    assert.equal(milestoneBadgeKey(milestones[0]), 'milestone_highlight_10');
    assert.equal(discoverBadgeKey('strongs'), 'discover_strongs');

    const keys = new Set([
        ...Object.entries(catalog).flatMap(([kind, badges]) =>
            badges.map((badge) => streakBadgeKey(kind as 'prayer', badge.days))),
        ...milestones.map(milestoneBadgeKey),
        ...discoverBadges.map((badge) => discoverBadgeKey(badge.key)),
    ]);
    assert.equal(keys.size, 75);
    for (const key of keys) assert.match(key, /^[a-z0-9_]{1,64}$/);
});

test('keys match mobile: streaks first, then Milestones, then Discover', () => {
    // The same input and expected list as the mobile badge_inbox_test.dart.
    assert.deepEqual(sample().map((badge) => badge.key), [
        'streak_app_open_3',
        'streak_app_open_7',
        'streak_prayer_3',
        'milestone_highlight_10',
        'discover_help',
        'discover_strongs',
    ]);
    const [first] = sample();
    assert.equal(first.group, 'streak');
    assert.equal(first.kind, 'app_open');
    assert.equal(first.days, 3);
    assert.equal(first.art, 'app_open_3.svg');
    assert.equal(sample()[3].milestone?.key, 'highlight_10');
    assert.equal(sample()[4].discover?.key, 'help');
});

test('the baseline always takes Milestones and takes account badges only before tracking starts', () => {
    assert.deepEqual(baselineKeys(sample(), true), ['milestone_highlight_10']);
    assert.deepEqual(baselineKeys(sample(), false), [
        'streak_app_open_3',
        'streak_app_open_7',
        'streak_prayer_3',
        'milestone_highlight_10',
        'discover_help',
        'discover_strongs',
        TRACKING_STARTED,
    ]);
});

test('unseen skips seen keys, so a Milestone earned again never returns', () => {
    const unseen = unseenBadges(sample(), new Set(['milestone_highlight_10', 'streak_app_open_3']));
    assert.deepEqual(unseen.map((badge) => badge.key), [
        'streak_app_open_7',
        'streak_prayer_3',
        'discover_help',
        'discover_strongs',
    ]);
});
