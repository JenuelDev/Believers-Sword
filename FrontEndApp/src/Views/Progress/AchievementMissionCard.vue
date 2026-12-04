<script setup lang="ts">
import { BookStar24Regular, ChevronRight24Regular, Heart24Regular } from '@vicons/fluent';
import { Fire } from '@vicons/fa';
import { useI18n } from 'vue-i18n';
import type { Mission } from './achievements';
import AchievementMilestoneProgress from './AchievementMilestoneProgress.vue';
import AchievementWeek from './AchievementWeek.vue';

defineProps<{ mission: Mission; summary?: boolean }>();
defineEmits<{ (event: 'open'): void }>();
const { t } = useI18n();
const icons = { app_open: Fire, prayer: Heart24Regular, devotion: BookStar24Regular };
</script>

<template>
    <article class="achievement-panel mission-card" :class="{ 'streak-summary': summary }" :data-kind="mission.kind">
        <div class="mission-heading">
            <span class="mission-icon"><component :is="icons[mission.kind]" aria-hidden="true" /></span>
            <div>
                <h2>{{ t(summary ? 'streakDaily' : `achievementMission_${mission.kind}`) }}</h2>
                <p>{{ t(`achievementPrompt_${mission.kind}`) }}</p>
            </div>
            <ChevronRight24Regular class="mission-chevron" aria-hidden="true" />
        </div>
        <div class="mission-counts">
            <strong>{{ t('streakCurrentDays', { count: mission.stats.current }) }}</strong>
            <span v-if="!summary">{{ t('streakBestDays', { count: mission.stats.best }) }}</span>
        </div>
        <p v-if="!summary" class="achievement-muted">{{ t('achievementCount', { earned: mission.earned.length, total: mission.badges.length }) }}</p>
        <AchievementWeek v-if="summary || mission.total" :mission="mission" />
        <AchievementMilestoneProgress v-if="mission.next" :mission="mission" :badge="mission.next" />
        <p v-else>{{ t('streakAllMissionsComplete') }}</p>
        <button class="achievement-tile-action" type="button"
            :aria-label="t(summary ? 'streakDaily' : `achievementMission_${mission.kind}`)" @click="$emit('open')" />
    </article>
</template>
