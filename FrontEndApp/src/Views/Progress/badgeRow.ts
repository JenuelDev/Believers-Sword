/**
 * The All view's row of three streak badges: the two latest earned and the next one,
 * filled from the upcoming (or, once all are earned, earlier) ones. Matches mobile.
 */
export function previewBadges<T>(badges: readonly T[], earnedCount: number): T[] {
    const size = 3;
    const start = Math.min(Math.max(earnedCount - (size - 1), 0), Math.max(badges.length - size, 0));
    return badges.slice(start, start + size);
}
