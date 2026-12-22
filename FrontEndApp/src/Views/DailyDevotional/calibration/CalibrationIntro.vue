<script setup lang="ts">
// Invites a reader who hasn't calibrated to get a year for their season of life. "Not now" hides it on this device
// for good; the header's Calibrate button stays.
import { NButton } from 'naive-ui';
import { Icon } from '@iconify/vue';
import { useI18n } from 'vue-i18n';
import { useDevotionalPlanStore } from '../../../store/devotionalPlanStore';

const emit = defineEmits<{ calibrate: [] }>();
const { t, locale } = useI18n();
const planStore = useDevotionalPlanStore();
</script>

<template>
    <section v-if="planStore.showIntro" class="calibrate-intro" :aria-label="t('devotionalCalibrationIntroTitle')">
        <Icon icon="mdi:tune-variant" class="calibrate-intro-icon" aria-hidden="true" />
        <div class="calibrate-intro-copy">
            <strong>{{ t('devotionalCalibrationIntroTitle') }}</strong>
            <p>{{ t('devotionalCalibrationIntroBody') }}</p>
            <p v-if="locale !== 'English'" class="calibrate-intro-note">{{ t('devotionalCalibrationEnglishOnly') }}</p>
        </div>
        <div class="calibrate-intro-actions">
            <NButton quaternary size="small" @click="planStore.dismissIntro()">{{ t('devotionalCalibrationNotNow') }}</NButton>
            <NButton type="primary" size="small" @click="emit('calibrate')">{{ t('devotionalCalibrate') }}</NButton>
        </div>
    </section>
</template>

<style scoped>
.calibrate-intro {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 14px 16px;
    margin-bottom: 20px;
    border-radius: 14px;
    border: 1px solid color-mix(in srgb, var(--primary-color) 25%, transparent);
    background: color-mix(in srgb, var(--primary-color) 6%, transparent);
    text-align: left;
}
.calibrate-intro-icon { flex-shrink: 0; margin-top: 2px; font-size: 20px; color: var(--primary-color); }
.calibrate-intro-copy { flex: 1; min-width: 0; font-size: 13px; }
.calibrate-intro-copy p { margin: 2px 0 0; opacity: .7; line-height: 1.5; }
.calibrate-intro-copy .calibrate-intro-note { font-style: italic; font-size: 12px; }
.calibrate-intro-actions { display: flex; gap: 6px; align-self: center; flex-shrink: 0; }
@media (max-width: 560px) {
    .calibrate-intro { flex-wrap: wrap; }
    .calibrate-intro-actions { width: 100%; justify-content: flex-end; }
}
</style>
