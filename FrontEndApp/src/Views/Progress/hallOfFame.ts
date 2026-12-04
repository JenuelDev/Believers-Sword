// Hall of Fame display rules. No imports, so node --test can load it directly.

export type Medal = 'gold' | 'silver' | 'bronze';

/** Gold, silver and bronze for the first three ranks. */
export const medalFor = (rank: number): Medal | null =>
    rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : null;

export type YouState = 'guest' | 'loading' | 'ranked' | 'unranked';

/** Which You card to show: sign in, nothing yet, your rank, or "not ranked yet". */
export const youState = (signedIn: boolean, me: { rank: number | null } | null): YouState =>
    !signedIn ? 'guest' : me === null ? 'loading' : me.rank === null ? 'unranked' : 'ranked';
