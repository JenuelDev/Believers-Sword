import { streakKinds, streakStats, dayKey, weekDates, earnedDates, type StreakKind } from '../../util/streakCalendar';
import milestones from '../../assets/streak_badges/milestones.json';

export type Badge = { days: number; art: string };
export type Mission = ReturnType<typeof buildMission>;
export const kinds = streakKinds;

const art = import.meta.glob('../../assets/streak_badges/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const badgeUrl = (badge: Badge) => art[`../../assets/streak_badges/${badge.art}`];

export function buildMission(kind: StreakKind, activity: Iterable<string>, today: string) {
    const days = new Set(activity);
    const stats = streakStats(days, today);
    const badges: Badge[] = [...milestones[kind]].sort((a, b) => a.days - b.days);
    const earned = badges.filter((badge) => stats.best >= badge.days);
    const next = badges.find((badge) => stats.best < badge.days);
    const week = weekDates(new Date(`${today}T12:00:00`)).map((date) => {
        const key = dayKey(date);
        return { date, key, future: key > today, current: key === today, done: key <= today && days.has(key) };
    });
    return {
        kind, stats, badges, earned, next, week, total: days.size, latest: earned.at(-1),
        earnedOn: earnedDates(days, new Set(badges.map(({ days }) => days))),
    };
}

export function milestoneProgress(mission: Mission, badge: Badge) {
    return mission.stats.best >= badge.days ? badge.days : Math.min(mission.stats.current, badge.days);
}

export const dateLabel = (key: string) => new Intl.DateTimeFormat(undefined, {
    year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC',
}).format(new Date(`${key}T12:00:00Z`));
