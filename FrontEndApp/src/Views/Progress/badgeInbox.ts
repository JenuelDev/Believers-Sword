// Badge identity, the earned list, the one-time baseline and "unseen" for the new-badge dot and
// dialog. Keys and order match mobile (lib/screens/progress/badge_inbox.dart) and
// /api/achievements/seen. No Vite-only imports, so node --test can load it.
import { discoverBadges, type DiscoverBadge } from './discover';
import { milestones, milestoneStatus, type Milestone, type MilestoneCounts } from './milestones';
import type { StreakKind } from '../../util/streakCalendar';

/** Reserved seen key: some device has started tracking this account's seen badges. Never a badge. */
export const TRACKING_STARTED = 'tracking_started';

export type BadgeGroup = 'streak' | 'milestone' | 'discover';

/** One earned badge, keyed by its account-wide identity, with what the dialog shows. */
export type EarnedBadge = {
    key: string;
    group: BadgeGroup;
    kind?: StreakKind;
    days?: number;
    /** Streak art file, relative to assets/streak_badges/. */
    art?: string;
    milestone?: Milestone;
    discover?: DiscoverBadge;
};

/** A streak kind with the badges its best run has earned. */
export type EarnedMission = { kind: StreakKind; earned: readonly { days: number; art: string }[] };

export const streakBadgeKey = (kind: StreakKind, days: number) => `streak_${kind}_${days}`;
export const milestoneBadgeKey = (milestone: Milestone) => `milestone_${milestone.key}`;
export const discoverBadgeKey = (key: string) => `discover_${key}`;

/**
 * Every earned badge in dialog order: streaks (missions as given, in streakKinds order; each by
 * days), then Milestones and Discover in shelf order. Discover keys outside the catalog are ignored.
 */
export function earnedBadges(
    missions: readonly EarnedMission[],
    counts: MilestoneCounts,
    discovered: ReadonlySet<string>,
): EarnedBadge[] {
    return [
        ...missions.flatMap(({ kind, earned }) =>
            [...earned]
                .sort((a, b) => a.days - b.days)
                .map((badge): EarnedBadge => ({
                    key: streakBadgeKey(kind, badge.days),
                    group: 'streak',
                    kind,
                    days: badge.days,
                    art: badge.art,
                }))),
        ...milestones
            .filter((milestone) => milestoneStatus(milestone, counts) === 'streakEarned')
            .map((milestone): EarnedBadge => ({ key: milestoneBadgeKey(milestone), group: 'milestone', milestone })),
        ...discoverBadges
            .filter((badge) => discovered.has(badge.key))
            .map((discover): EarnedBadge => ({ key: discoverBadgeKey(discover.key), group: 'discover', discover })),
    ];
}

/**
 * What a device's first run marks seen. Milestones count this device's own data, so they are always
 * taken; streak and Discover badges come from the account and are taken (with TRACKING_STARTED)
 * only until some device has started tracking it.
 */
export function baselineKeys(earned: readonly EarnedBadge[], accountTracking: boolean): string[] {
    return [
        ...earned.filter((badge) => badge.group === 'milestone' || !accountTracking).map((badge) => badge.key),
        ...(accountTracking ? [] : [TRACKING_STARTED]),
    ];
}

/** Earned badges not yet seen. The seen list only grows, so a Milestone lost and earned again does not return. */
export const unseenBadges = (earned: readonly EarnedBadge[], seen: ReadonlySet<string>) =>
    earned.filter((badge) => !seen.has(badge.key));
