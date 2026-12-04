// The Milestones shelf catalog. Pure TS (no Vite imports) so node --test can load it.
// Add a source (and its counter in StreakProgress.vue) when a new kind of milestone joins the shelf.
export type MilestoneSource = 'highlights' | 'notes' | 'clipNotes' | 'bookmarks';
export type MilestoneCounts = Partial<Record<MilestoneSource, number>>;
/** Values double as i18n keys. */
export type MilestoneStatus = 'streakEarned' | 'achievementInProgress' | 'streakLocked';
export type Milestone = {
    key: string;
    source: MilestoneSource;
    goal: number;
    /** Relative to assets/streak_badges/. */
    art: string;
    nameKey: string;
    /** Translated with { count: goal }. */
    descriptionKey: string;
};

/** One source's goals. Art lives in `<folder>/<file>_<goal>.webp`; names are `achievementMilestone<Name><goal>`. */
const tiers = (
    source: MilestoneSource,
    key: string,
    folder: string,
    file: string,
    name: string,
    descriptionKey: string,
    goals: number[],
): Milestone[] =>
    goals.map((goal) => ({
        key: `${key}_${goal}`,
        source,
        goal,
        art: `${folder}/${file}_${goal}.webp`,
        nameKey: `achievementMilestone${name}${goal}`,
        descriptionKey,
    }));

/** Shelf order; entries of one source are listed by ascending goal. Keys match mobile. */
export const milestones: readonly Milestone[] = [
    ...tiers('highlights', 'highlight', 'highlight_badges', 'highlight', 'Highlight', 'achievementHighlightGoal', [10, 50, 100]),
    ...tiers('notes', 'notes', 'notes_taken', 'notes_taken', 'Notes', 'achievementNotesGoal', [10, 20, 50, 100]),
    ...tiers('clipNotes', 'clip_notes', 'clip_noted', 'clip_noted', 'ClipNotes', 'achievementClipNotesGoal', [10, 25, 50, 100]),
    ...tiers('bookmarks', 'bookmarks', 'bookmarked', 'bookmarked', 'Bookmarks', 'achievementBookmarksGoal', [10, 50, 100, 200]),
];

/** Earned once the count reaches the goal; the lowest unearned goal of a source is in progress, the rest locked. */
export function milestoneStatus(milestone: Milestone, counts: MilestoneCounts): MilestoneStatus {
    const count = counts[milestone.source] ?? 0;
    if (count >= milestone.goal) return 'streakEarned';
    const next = Math.min(...milestones
        .filter((item) => item.source === milestone.source && count < item.goal)
        .map((item) => item.goal));
    return next === milestone.goal ? 'achievementInProgress' : 'streakLocked';
}

export const earnedMilestoneCount = (counts: MilestoneCounts) =>
    milestones.filter((milestone) => milestoneStatus(milestone, counts) === 'streakEarned').length;

/** The "All" view of My Badges: only the goals already reached. */
export const earnedMilestones = (counts: MilestoneCounts) =>
    milestones.filter((milestone) => milestoneStatus(milestone, counts) === 'streakEarned');
