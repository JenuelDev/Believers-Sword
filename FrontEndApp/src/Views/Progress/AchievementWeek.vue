<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { Mission } from './achievements';
defineProps<{ mission: Mission }>();
const { t } = useI18n();
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const fullDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
function label(day: Mission['week'][number]) {
    const status = day.future ? 'achievementUpcoming' : day.done ? 'streakDayRecorded' : 'streakDayEmpty';
    return `${fullDate.format(day.date)} · ${t(status)}`;
}
</script>

<template>
    <div class="achievement-week">
        <span>{{ t('achievementHistory') }}</span>
        <ol role="list">
            <li v-for="day in mission.week" :key="day.key" :title="label(day)" :aria-current="day.current ? 'date' : undefined">
                <span class="achievement-sr">{{ label(day) }}</span>
                <span aria-hidden="true" class="activity-mark" :class="{ done: day.done, current: day.current, future: day.future }">
                    {{ day.done ? '✓' : day.future ? '' : '−' }}
                </span>
                <span aria-hidden="true">{{ weekday.format(day.date) }}</span>
            </li>
        </ol>
    </div>
</template>
