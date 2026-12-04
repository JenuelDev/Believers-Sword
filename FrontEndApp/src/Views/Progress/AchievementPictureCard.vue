<script setup lang="ts">
import { computed } from 'vue';
import { CheckmarkCircle24Filled, LockClosed24Regular, Flag24Regular, Phone24Regular } from '@vicons/fluent';
import { useI18n } from 'vue-i18n';
import type { MilestoneStatus } from './milestones';

// Full-bleed art card for the Milestones and Discover shelves. No status while counts are loading:
// the art and copy only. count/goal are for count-based (Milestones) cards. mobileOnly swaps the
// status icon for a phone ("Earn this in the mobile app"), earned or not.
const props = defineProps<{
    art: string;
    name: string;
    description: string;
    status?: MilestoneStatus;
    count?: number;
    goal?: number;
    mobileOnly?: boolean;
}>();
const { t } = useI18n();
const images = import.meta.glob('../../assets/streak_badges/*/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const icon = computed(() => props.mobileOnly ? Phone24Regular
    : props.status === 'streakEarned' ? CheckmarkCircle24Filled
        : props.status === 'streakLocked' ? LockClosed24Regular : Flag24Regular);
const label = computed(() => props.status === 'streakEarned' ? t('streakEarned')
    : props.count !== undefined && props.goal !== undefined ? `${props.count} / ${props.goal}` : '');
const iconLabel = computed(() => props.mobileOnly ? t('achievementMobileOnly') : props.status ? t(props.status) : '');
const showProgress = computed(() => props.status !== undefined && props.status !== 'streakEarned'
    && props.count !== undefined && props.goal !== undefined);
</script>

<template>
    <article class="picture-card" :data-status="status" :data-mobile-only="mobileOnly || undefined">
        <img :src="images[`../../assets/streak_badges/${art}`]" alt="" loading="lazy">
        <div v-if="status" class="picture-card-top">
            <span>{{ label }}</span>
            <span :title="iconLabel">
                <component :is="icon" aria-hidden="true" />
                <span v-if="mobileOnly || status !== 'streakEarned'" class="achievement-sr">{{ iconLabel }}</span>
            </span>
        </div>
        <div class="picture-card-body">
            <h3>{{ name }}</h3>
            <p>{{ description }}</p>
            <progress v-if="showProgress" :value="count" :max="goal" :aria-label="name" />
        </div>
    </article>
</template>
