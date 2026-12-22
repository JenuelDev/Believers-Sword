<script setup lang="ts">
import { NButton, NModal } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import type { JourneyFinish } from '../../../store/journeyStore';
import type { JourneyStage } from '../core/models';

// Shown after a step, a stage or a skip test is finished: the diamonds earned (or the replay note)
// and a game's first-try score. Closing it is the only way out (emits close).
defineProps<{ finish: JourneyFinish; stage: JourneyStage; correct?: number | null; total?: number | null }>();
const emit = defineEmits<{ close: [] }>();
const { t } = useI18n();
</script>

<template>
    <NModal :show="true" :mask-closable="false" :close-on-esc="false" :auto-focus="true">
        <div class="finish-card" role="dialog" aria-modal="true" :aria-label="finish.stageFinished ? t('journeyStageComplete') : t('journeyStepComplete')">
            <div class="finish-icon" :data-stage="finish.stageFinished">{{ finish.stageFinished ? '🏆' : '✓' }}</div>
            <h2 class="finish-title">{{ finish.stageFinished ? t('journeyStageComplete') : t('journeyStepComplete') }}</h2>
            <p v-if="finish.stageFinished" class="finish-stage">{{ stage.title }}</p>
            <p v-if="finish.diamonds > 0" class="finish-diamonds">
                <span aria-hidden="true">💎</span> {{ t('journeyEarnedDiamonds', { count: finish.diamonds }, finish.diamonds) }}
            </p>
            <p v-else class="finish-note">{{ t('journeyNoNewDiamonds') }}</p>
            <p v-if="correct != null && total" class="finish-note">{{ t('journeyFirstTry', { correct, total }) }}</p>
            <NButton type="primary" block size="large" @click="emit('close')">{{ t('journeyContinue') }}</NButton>
        </div>
    </NModal>
</template>

<style scoped>
.finish-card {
    width: min(360px, calc(100vw - 32px)); padding: 24px; border-radius: 16px; text-align: center;
    background: var(--theme-bg-elevated); color: var(--theme-text); box-shadow: 0 12px 40px rgb(0 0 0 / 0.25);
}
.finish-icon {
    width: 64px; height: 64px; margin: 0 auto 12px; display: grid; place-items: center; border-radius: 999px;
    font-size: 32px; color: #fff; background: #22a45d;
}
.finish-icon[data-stage='true'] { background: #f2b705; }
.finish-title { margin: 0 0 8px; font-size: 1.25rem; font-weight: 700; }
.finish-stage { margin: 0 0 12px; font-weight: 600; }
.finish-diamonds { margin: 0 0 8px; font-size: 1.1rem; font-weight: 700; }
.finish-note { margin: 0 0 12px; color: var(--theme-text-soft); }
</style>
