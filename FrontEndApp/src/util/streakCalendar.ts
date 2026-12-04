export const streakKinds = ['app_open', 'prayer', 'devotion'] as const;
export type StreakKind = typeof streakKinds[number];

export function dayKey(date = new Date()): string {
    return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0'),
    ].join('-');
}

export function streakStats(days: Iterable<string>, today: string) {
    const ordinal = (key: string) => Date.parse(`${key}T00:00:00Z`) / 86_400_000;
    const end = ordinal(today);
    const dates = [...new Set([...days].map(ordinal))]
        .filter(Number.isFinite).sort((a, b) => a - b);
    let run = 0;
    let best = 0;
    let current = 0;
    let doneToday = false;
    let previous = -Infinity;
    for (const date of dates) {
        run = date === previous + 1 ? run + 1 : 1;
        best = Math.max(best, run);
        if (end - date === 0 || end - date === 1) current = run;
        if (end === date) doneToday = true;
        previous = date;
    }
    return { current, best, doneToday };
}

export function weekDates(now = new Date()): Date[] {
    const monday = now.getDate() - ((now.getDay() + 6) % 7);
    return Array.from({ length: 7 }, (_, i) =>
        new Date(now.getFullYear(), now.getMonth(), monday + i));
}

export function earnedDates(days: Iterable<string>, thresholds: Set<number>): Map<number, string> {
    const dates = [...new Set(days)].map((key) => ({
        key, date: Date.parse(`${key}T00:00:00Z`) / 86400000,
    })).filter(({ date }) => Number.isFinite(date)).sort((a, b) => a.date - b.date);
    const earned = new Map<number, string>();
    let previous = -Infinity;
    let run = 0;
    for (const { key, date } of dates) {
        run = date === previous + 1 ? run + 1 : 1;
        if (thresholds.has(run) && !earned.has(run)) earned.set(run, key);
        previous = date;
    }
    return earned;
}
