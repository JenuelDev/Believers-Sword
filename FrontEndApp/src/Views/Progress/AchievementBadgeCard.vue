<script setup lang="ts">
import { computed } from 'vue';
import { CheckmarkCircle24Filled, LockClosed24Regular, Flag24Regular } from '@vicons/fluent';
import { useI18n } from 'vue-i18n';
import { badgeUrl, milestoneProgress, type Mission, type Badge } from './achievements';
// compact: the All view's row of three — smaller art, no rule line, count under the bar.
const props = defineProps<{ mission: Mission; badge: Badge; animate?: boolean; compact?: boolean }>();
defineEmits<{ (event: 'open'): void }>();
const { t } = useI18n();
const status = computed(() => props.mission.earnedOn.has(props.badge.days) ? 'streakEarned'
    : props.mission.next?.days === props.badge.days ? 'achievementInProgress' : 'streakLocked');
</script>

<template>
    <article class="achievement-panel earned-badge" :class="{ 'new-badge': animate, compact }" :data-kind="mission.kind" :data-status="status">
        <img :src="badgeUrl(badge)" alt="" loading="lazy">
        <h3>{{ t('achievementDays', { count: badge.days }, badge.days) }}</h3>
        <p v-if="!compact">{{ t(`achievementRule_${mission.kind}`, { count: badge.days }) }}</p>
        <span class="badge-corner" :title="t(status)">
            <component :is="status === 'streakEarned' ? CheckmarkCircle24Filled : status === 'streakLocked' ? LockClosed24Regular : Flag24Regular" aria-hidden="true"/>
        </span>
        <span v-if="status === 'streakEarned'" class="earned-status">{{ t(status) }}</span>
        <div v-else class="badge-count milestone-progress">
            <progress :value="milestoneProgress(mission, badge)" :max="badge.days" :aria-label="t(status)" />
            <span>{{ milestoneProgress(mission, badge) }} / {{ badge.days }}</span>
        </div>
        <button class="achievement-tile-action" type="button" aria-haspopup="dialog"
            :aria-label="`${t(`streakKind_${mission.kind}`)} · ${t('streakBadgeDays', { count: badge.days })} · ${t(status)}`" @click="$emit('open')" />
    </article>
</template>
