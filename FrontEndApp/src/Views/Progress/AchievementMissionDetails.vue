<script setup lang="ts">
import { computed } from 'vue';
import { CheckmarkCircle24Filled, ChevronRight24Regular, Flag24Regular, LockClosed24Regular } from '@vicons/fluent';
import { useI18n } from 'vue-i18n';
import { badgeUrl, dateLabel, milestoneProgress, type Mission, type Badge } from './achievements';
import AchievementMilestoneProgress from './AchievementMilestoneProgress.vue';
import AchievementWeek from './AchievementWeek.vue';
const props = defineProps<{ mission: Mission }>();
defineEmits<{ (event: 'badge', badge: Badge): void }>();
const { t } = useI18n();
const featured = computed(() => props.mission.latest ?? props.mission.next);
</script>

<template>
    <div class="achievement-mission-details" :data-kind="mission.kind">
        <header class="achievement-hero mission-hero">
            <template v-if="featured">
                <img class="mission-featured-art" :src="badgeUrl(featured)" alt="">
                <span>{{ t(mission.latest ? 'achievementLatestBadge' : 'achievementNextGoal') }}</span>
                <h2>{{ t('streakBadgeDays', { count: featured.days }) }}</h2>
            </template>
            <strong>{{ t('streakCurrentDays', { count: mission.stats.current }) }}</strong>
            <p>{{ t(`achievementPrompt_${mission.kind}`) }}</p>
            <AchievementMilestoneProgress v-if="mission.next" :mission="mission" :badge="mission.next" />
        </header>
        <details class="achievement-panel mission-detail-stats">
            <summary>{{ t('achievementHistory') }}</summary>
            <div class="mission-counts">
                <span>{{ t('streakBestDays', { count: mission.stats.best }) }}</span>
                <span>{{ t('streakTotalDays', { count: mission.total }) }}</span>
            </div>
            <template v-if="mission.next">
                <p>{{ t('achievementNextGoal') }} · {{ t('streakBadgeDays', { count: mission.next.days }) }}</p>
                <p>{{ t('achievementRemaining', { count: mission.next.days - milestoneProgress(mission, mission.next) }, mission.next.days - milestoneProgress(mission, mission.next)) }}</p>
            </template>
            <p v-else>{{ t('streakAllMissionsComplete') }}</p>
            <AchievementWeek :mission="mission" />
        </details>
        <section class="achievement-panel">
            <h2>{{ t('achievementMilestones') }}</h2>
            <ul class="achievement-milestone-list">
                <li v-for="badge of mission.badges" :key="badge.days"
                    :class="{ 'milestone-earned': mission.earnedOn.has(badge.days), 'milestone-next': mission.next?.days === badge.days }">
                    <img :src="badgeUrl(badge)" alt="" loading="lazy">
                    <div class="achievement-milestone-copy">
                        <h3>{{ t('streakBadgeDays', { count: badge.days }) }}</h3>
                        <p>{{ t(`achievementRule_${mission.kind}`, { count: badge.days }) }}</p>
                        <span v-if="mission.earnedOn.has(badge.days)" class="earned-status">
                            <CheckmarkCircle24Filled aria-hidden="true" />{{ t('streakEarned') }}
                            <span>{{ t('achievementUnlockedOn', { date: dateLabel(mission.earnedOn.get(badge.days)!) }) }}</span>
                        </span>
                        <template v-else-if="mission.next?.days === badge.days">
                            <span class="milestone-status"><Flag24Regular aria-hidden="true" />{{ t('achievementInProgress') }}</span>
                            <AchievementMilestoneProgress :mission="mission" :badge="badge" />
                        </template>
                        <span v-else class="milestone-status"><LockClosed24Regular aria-hidden="true" />{{ t('streakLocked') }}</span>
                    </div>
                    <ChevronRight24Regular class="mission-chevron" aria-hidden="true" />
                    <button type="button" class="achievement-tile-action" aria-haspopup="dialog"
                        :aria-label="t('streakBadgeDays', { count: badge.days })" @click="$emit('badge', badge)" />
                </li>
            </ul>
        </section>
    </div>
</template>
