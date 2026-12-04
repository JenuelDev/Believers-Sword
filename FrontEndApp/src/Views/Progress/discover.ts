// The Discover shelf catalog: one-time badges for trying each feature. Pure TS (no Vite imports) so
// node --test can load it. Keys are shared with mobile and the backend (`user_achievements.key`).
export type Platform = 'desktop' | 'web';
export type DiscoverBadge = {
    key: string;
    /** Relative to assets/streak_badges/. */
    art: string;
    nameKey: string;
    hintKey: string;
    /** Platforms without the feature: the card shows a phone icon ("Earn this in the mobile app"). */
    mobileOnlyOn: readonly Platform[];
};

const badge = (key: string, file: string, name: string, mobileOnlyOn: readonly Platform[] = []): DiscoverBadge => ({
    key,
    art: `discover/${file}.webp`,
    nameKey: `achievementDiscover${name}`,
    hintKey: `achievementDiscover${name}Hint`,
    mobileOnlyOn,
});

/** Shelf order (same as mobile). */
export const discoverBadges: readonly DiscoverBadge[] = [
    badge('verse_reader', 'bible_reader', 'VerseReader'),
    badge('appearance', 'tried_theme_change', 'Appearance'),
    badge('split_screen', 'used_split_screen', 'SplitScreen'),
    badge('help', 'checked_help_page', 'Help'),
    badge('sermons', 'viewed_sermons_in_grow', 'Sermons'),
    badge('infographics', 'checked_wesley_huffs_infographics', 'Infographics', ['web']),
    badge('family_tree', 'checked_family_tree_in_grow', 'FamilyTree'),
    badge('bible_questions', 'checked_bible_questions_in_grow', 'BibleQuestions'),
    badge('copy_verse', 'have_tried_copy_verse_function', 'CopyVerse'),
    badge('export_image', 'tried_exporting_verse_as_image', 'ExportImage', ['desktop', 'web']),
    badge('cross_references', 'tried_checking_cross_reference', 'CrossReferences'),
    badge('strongs', 'have_tried_strongs', 'Strongs'),
    badge('share_verse', 'tried_sharing_verse', 'ShareVerse', ['desktop', 'web']),
    badge('sync_subscriber', 'subscribed_to_sync', 'SyncSubscriber'),
];

/** Earned or locked (no "in progress"); a badge earned on the phone keeps its phone marker. */
export const discoverState = (badge: DiscoverBadge, earned: ReadonlySet<string>, platform: Platform) => ({
    status: earned.has(badge.key) ? ('streakEarned' as const) : ('streakLocked' as const),
    mobileOnly: badge.mobileOnlyOn.includes(platform),
});

/** The "All" view of My Badges: only earned badges, in shelf order. */
export const earnedDiscover = (earned: ReadonlySet<string>) =>
    discoverBadges.filter((item) => earned.has(item.key));
