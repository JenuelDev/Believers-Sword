import { defineStore } from 'pinia';
import { computed } from 'vue';
import { dayKey, streakStats, weekDates } from '../util/streakCalendar';
import { useStreakProgressStore } from './streakProgressStore';

export interface StreakDay {
    date: Date;
    prayed: boolean;
    isToday: boolean;
}

export const usePrayerStreakStore = defineStore('prayerStreakStoreId', () => {
    const progress = useStreakProgressStore();
    const days = computed(() => new Set(Object.keys(progress.records.days.prayer)));
    const durations = computed(() => new Map(Object.entries(progress.records.days.prayer)));
    const prayedToday = computed(() => days.value.has(progress.today));
    const currentStreak = computed(() => streakStats(days.value, progress.today).current);

    function durationForDay(day = progress.today): number {
        return durations.value.get(day) ?? 0;
    }
    const todayDuration = computed(() => durationForDay());
    const weekDays = computed<StreakDay[]>(() => {
        const today = new Date(`${progress.today}T12:00:00`);
        return weekDates(today).map((date) => ({
            date,
            prayed: days.value.has(dayKey(date)),
            isToday: dayKey(date) === progress.today,
        }));
    });

    const loadDays = () => progress.sync();

    async function recordTodayPrayed(durationSeconds = 0) {
        return progress.record('prayer', dayKey(), durationSeconds);
    }

    return { days, durations, prayedToday, todayDuration, durationForDay, currentStreak, weekDays, loadDays, recordTodayPrayed };
});
