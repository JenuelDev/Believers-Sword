// Discover badge records, kept per owner in localStorage: earned keys with their earned time, plus the
// ones still to upload. Pure (no Vite/Pinia imports) so node --test can load it.
export type AchievementRecords = { earned: Record<string, string>; pending: Record<string, string> };
export type RemoteBadge = { key: string; earned_at: string };

const isStringMap = (value: unknown): value is Record<string, string> =>
    !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.values(value).every((item) => typeof item === 'string');

export function parseRecords(raw: string | null): AchievementRecords {
    try {
        const data = raw ? JSON.parse(raw) : null;
        const earned = data?.earned ?? {};
        const pending = data?.pending ?? {};
        if (isStringMap(earned) && isStringMap(pending)) return { earned, pending };
    } catch {
        // Unreadable data is rebuilt by the next account pull.
    }
    return { earned: {}, pending: {} };
}

/** The earlier of two ISO times; an unreadable time loses. */
function earliest(current: string | undefined, candidate: string): string {
    if (current === undefined) return candidate;
    const a = Date.parse(current);
    const b = Date.parse(candidate);
    if (Number.isNaN(a)) return candidate;
    if (Number.isNaN(b)) return current;
    return b < a ? candidate : current;
}

/** Earns [key] at [at]; already earned → the same records. Guests keep badges on the device only. */
export function recordBadge(records: AchievementRecords, key: string, at: string, isGuest: boolean): AchievementRecords {
    if (records.earned[key] !== undefined) return records;
    return {
        earned: { ...records.earned, [key]: at },
        pending: isGuest ? records.pending : { ...records.pending, [key]: at },
    };
}

/** Moves signed-out badges into an account (earliest time wins); the caller then clears the guest record. */
export function mergeGuest(guest: AchievementRecords, account: AchievementRecords): AchievementRecords {
    const earned = { ...account.earned };
    const pending = { ...account.pending };
    for (const [key, at] of Object.entries(guest.earned)) {
        earned[key] = pending[key] = earliest(earned[key], at);
    }
    return { earned, pending };
}

/** Adds the account's badges from the server, keeping the earliest earned time. */
export function applyRemote(records: AchievementRecords, remote: readonly RemoteBadge[]): AchievementRecords {
    const earned = { ...records.earned };
    for (const { key, earned_at } of remote) earned[key] = earliest(earned[key], earned_at);
    return { earned, pending: records.pending };
}

/** Drops uploaded entries, unless one was re-recorded with another time while the upload ran. */
export function clearUploaded(records: AchievementRecords, batch: readonly (readonly [string, string])[]): AchievementRecords {
    const pending = { ...records.pending };
    for (const [key, at] of batch) {
        if (pending[key] === at) delete pending[key];
    }
    return { earned: records.earned, pending };
}
