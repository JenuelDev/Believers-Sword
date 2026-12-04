import { defineStore } from 'pinia';
import { computed } from 'vue';
import { dayKey, streakStats, weekDates } from '../util/streakCalendar';
import { useStreakProgressStore } from './streakProgressStore';

export interface DevotionStreakDay {
    date: Date;
    completed: boolean;
    isToday: boolean;
}

export const useDevotionStreakStore = defineStore('devotionStreakStoreId', () => {
    const progress = useStreakProgressStore();
    const days = computed(() => new Set(Object.keys(progress.records.days.devotion)));
    const completedToday = computed(() => days.value.has(progress.today));
    const currentStreak = computed(() => streakStats(days.value, progress.today).current);
    const weekDays = computed<DevotionStreakDay[]>(() => {
        const today = new Date(`${progress.today}T12:00:00`);
        return weekDates(today).map((date) => ({
            date,
            completed: days.value.has(dayKey(date)),
            isToday: dayKey(date) === progress.today,
        }));
    });

    const loadDays = () => progress.sync();

    async function recordTodayCompleted() {
        return Boolean(progress.record('devotion'));
    }

    return { days, completedToday, currentStreak, weekDays, loadDays, recordTodayCompleted };
});
