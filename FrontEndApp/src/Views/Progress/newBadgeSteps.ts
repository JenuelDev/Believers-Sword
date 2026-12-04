// The new-badges dialog's stepping and when it opens. Pure TS so node --test can load it.

/** The "2 of 3" counter's values; none for a single badge. */
export const stepLabel = (index: number, total: number) => (total > 1 ? { index: index + 1, total } : null);

/** The last badge shows Done instead of Next. */
export const isLast = (index: number, total: number) => index >= total - 1;

/** The dialog shows a copy of `unseen` taken when it opens: a badge earned meanwhile waits its turn. */
export const snapshotUnseen = <T>(current: readonly T[]): T[] => [...current];

/**
 * Opens only on Achievements itself (My Badges or Missions; never a mission detail, an open badge
 * detail or a popup window), one dialog at a time.
 */
export const canCelebrate = (state: { unseen: number; missionOpen: boolean; popup: boolean; showing: boolean }) =>
    state.unseen > 0 && !state.missionOpen && !state.popup && !state.showing;
