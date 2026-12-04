<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { NButton, NModal } from 'naive-ui';
import { Phone24Regular } from '@vicons/fluent';
import { useI18n } from 'vue-i18n';
import { badgeUrl } from './achievements';
import { discoverState } from './discover';
import type { EarnedBadge } from './badgeInbox';
import { isLast, stepLabel } from './newBadgeSteps';

// Celebrates newly earned badges one at a time: Next, then Done. Closing it any way (Done, the
// close button, Esc or the mask) emits `close`; the page then marks every listed badge seen.
const props = defineProps<{ badges: EarnedBadge[] }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();
const images = import.meta.glob('../../assets/streak_badges/*/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const platform = window.isElectron ? 'desktop' : 'web';
const index = ref(0);
watch(() => props.badges, () => { index.value = 0; });

const counter = computed(() => stepLabel(index.value, props.badges.length));
const last = computed(() => isLast(index.value, props.badges.length));
const shown = computed(() => {
    const badge = props.badges[index.value];
    if (!badge) return null;
    if (badge.group === 'streak' && badge.kind && badge.days !== undefined && badge.art) {
        return {
            key: badge.key,
            art: badgeUrl({ days: badge.days, art: badge.art }),
            picture: false,
            name: t(`achievementMission_${badge.kind}`),
            caption: t('achievementDays', { count: badge.days }, badge.days),
            detail: t(`achievementRule_${badge.kind}`, { count: badge.days }),
            mobileOnly: false,
        };
    }
    if (badge.milestone) {
        return {
            key: badge.key,
            art: images[`../../assets/streak_badges/${badge.milestone.art}`],
            picture: true,
            name: t(badge.milestone.nameKey),
            caption: null,
            detail: t(badge.milestone.descriptionKey, { count: badge.milestone.goal }),
            mobileOnly: false,
        };
    }
    if (badge.discover) {
        return {
            key: badge.key,
            art: images[`../../assets/streak_badges/${badge.discover.art}`],
            picture: true,
            name: t(badge.discover.nameKey),
            caption: null,
            detail: t(badge.discover.hintKey),
            mobileOnly: discoverState(badge.discover, new Set([badge.discover.key]), platform).mobileOnly,
        };
    }
    return null;
});

function next() {
    if (last.value) emit('close');
    else index.value++;
}
</script>

<template>
    <NModal :show="badges.length > 0" preset="card" :title="t(badges.length > 1 ? 'achievementNewBadges' : 'achievementNewBadge')"
        style="width: min(420px, 92vw); max-height: 85vh" content-style="overflow-y: auto; min-height: 0"
        @update:show="(open: boolean) => { if (!open) emit('close'); }">
        <div v-if="shown" :key="shown.key" class="achievement-badge-detail new-badge-detail">
            <p v-if="counter" class="new-badge-counter">{{ t('achievementBadgeOf', counter) }}</p>
            <img :src="shown.art" alt="" :class="{ 'new-badge-picture': shown.picture }">
            <strong class="new-badge-name">
                {{ shown.name }}
                <Phone24Regular v-if="shown.mobileOnly" class="new-badge-phone" role="img" :aria-label="t('achievementMobileOnly')" />
            </strong>
            <p v-if="shown.caption">{{ shown.caption }}</p>
            <p>{{ shown.detail }}</p>
        </div>
        <template #footer>
            <NButton type="primary" block @click="next">{{ t(last ? 'achievementDone' : 'achievementNext') }}</NButton>
        </template>
    </NModal>
</template>
