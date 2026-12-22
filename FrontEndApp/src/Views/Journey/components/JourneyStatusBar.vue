<script setup lang="ts">
import { computed } from 'vue';
import { NIcon } from 'naive-ui';
import { CloudOff24Regular, Diamond24Filled, Heart24Filled, Person24Regular, ArrowSync24Regular } from '@vicons/fluent';
import { useI18n } from 'vue-i18n';
import { useJourneyStore } from '../../../store/journeyStore';
import { MAX_LIVES } from '../../../store/journey/journeyLives';

// The Journey's top bar: streak, diamonds and energy, then the offline, pending-sync and guest notices.
const { t } = useI18n();
const journey = useJourneyStore();
const lives = computed(() => journey.lives.known ? journey.lives.lives : '-');
// Web always has an account; only the desktop app has guests.
const showGuest = computed(() => journey.isGuest && window.isElectron);
const streakLabel = computed(() => `${t('journeyStreakLabel')}: ${journey.streak.current}`);
const diamondsLabel = computed(() => `${t('journeyDiamondsLabel')}: ${journey.diamonds}`);
const energyLabel = computed(() => `${t('journeyEnergyLabel')}: ${lives.value}/${MAX_LIVES}`);
</script>

<template>
    <div class="journey-status">
        <div class="status-row">
            <span
                class="status-tile fire"
                :class="{ lit: journey.streak.today_done }"
                :aria-label="streakLabel"
                role="img"
            >
                <span class="status-icon" aria-hidden="true">🔥</span>
                <span class="status-text" aria-hidden="true">
                    <span class="status-value">{{ journey.streak.current }}</span>
                    <span class="status-label">{{ t('journeyStreakLabel') }}</span>
                </span>
            </span>
            <span class="status-tile diamond" :aria-label="diamondsLabel" role="img">
                <NIcon size="30" class="status-icon" aria-hidden="true"><Diamond24Filled /></NIcon>
                <span class="status-text" aria-hidden="true">
                    <span class="status-value">{{ journey.diamonds }}</span>
                    <span class="status-label">{{ t('journeyDiamondsLabel') }}</span>
                </span>
            </span>
            <span class="status-tile heart" :aria-label="energyLabel" role="img">
                <NIcon size="30" class="status-icon" aria-hidden="true"><Heart24Filled /></NIcon>
                <span class="status-text" aria-hidden="true">
                    <span class="status-value">{{ lives }}/{{ MAX_LIVES }}</span>
                    <span class="status-label">{{ t('journeyEnergyLabel') }}</span>
                </span>
            </span>
        </div>
        <div v-if="journey.offline" class="status-notice" role="status">
            <NIcon size="16" aria-hidden="true"><CloudOff24Regular /></NIcon>
            <span>{{ t('journeyOfflineNotice') }}</span>
        </div>
        <!-- A guest has no account to sync to: the sign-in notice says it instead. -->
        <div v-if="journey.pendingCount > 0 && !journey.isGuest" class="status-notice" role="status">
            <NIcon size="16" aria-hidden="true"><ArrowSync24Regular /></NIcon>
            <span>{{ t('journeyPendingSync', { count: journey.pendingCount }, journey.pendingCount) }}</span>
        </div>
        <div v-if="showGuest" class="status-notice">
            <NIcon size="16" aria-hidden="true"><Person24Regular /></NIcon>
            <span>{{ t('journeySignInToSave') }}</span>
        </div>
    </div>
</template>

<style scoped>
.journey-status { display: flex; flex-direction: column; gap: 8px; }
/* Soft tiles in each count's colour: a filled icon, the number and what it counts (read-outs, not buttons). */
.status-row { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.status-tile {
    --tile: #f26b1d;
    display: flex; align-items: center; gap: 8px; padding: 9px 8px 9px 10px; border-radius: 16px; min-width: 0;
    background: color-mix(in srgb, var(--tile) 13%, var(--theme-bg-main)); color: var(--theme-text);
}
.status-tile.diamond { --tile: #f2b705; }
.status-tile.heart { --tile: #e5484d; }
.status-icon { flex-shrink: 0; color: var(--tile); font-size: 28px; line-height: 1; }
/* The fire is dim until today's step is done. */
.status-tile.fire .status-icon { opacity: 0.4; }
.status-tile.fire.lit .status-icon { opacity: 1; }
.status-text { display: flex; flex-direction: column; min-width: 0; }
.status-value { font-size: 1.35rem; font-weight: 800; line-height: 1.1; font-variant-numeric: tabular-nums; }
.status-label {
    font-size: 0.8rem; color: var(--theme-text-soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.status-notice {
    display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 10px;
    background: var(--theme-bg-soft); color: var(--theme-text-soft); font-size: 0.875rem;
}
.status-notice :deep(.n-icon) { flex-shrink: 0; }
</style>
