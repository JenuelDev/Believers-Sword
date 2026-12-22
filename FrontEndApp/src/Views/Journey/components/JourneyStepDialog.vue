<script setup lang="ts">
import { computed } from 'vue';
import { NButton, NIcon, NModal } from 'naive-ui';
import { Diamond24Filled } from '@vicons/fluent';
import { useI18n } from 'vue-i18n';
import { isGameStep, playableQuestions, type JourneyStep } from '../core/models';
import { kindLabelKey, stepAction, type JourneyNodeState } from './journeyPath';

// The small card a step node opens: its kind, title, diamonds and (for games) question count,
// with Start / Play again, or a disabled note while it's locked. Emits start or close.
const props = defineProps<{ step: JourneyStep | null; state: JourneyNodeState }>();
const emit = defineEmits<{ start: []; close: [] }>();
const { t } = useI18n();

const action = computed(() => stepAction(props.state));
const questions = computed(() => props.step && isGameStep(props.step) ? playableQuestions(props.step).length : null);
</script>

<template>
    <NModal :show="step !== null" :auto-focus="true" @update:show="(show: boolean) => { if (!show) emit('close'); }">
        <div v-if="step" class="step-card" role="dialog" aria-modal="true" :aria-label="step.title">
            <span class="step-kind">{{ t(kindLabelKey(step.kind)) }}</span>
            <h2 class="step-title">{{ step.title }}</h2>
            <div class="step-meta">
                <span class="step-diamonds">
                    <NIcon size="16" aria-hidden="true"><Diamond24Filled /></NIcon>
                    {{ t('journeyStepDiamonds', { count: step.diamonds }, step.diamonds) }}
                </span>
                <span v-if="questions !== null">{{ t('journeyQuestionCount', { count: questions }, questions) }}</span>
            </div>
            <NButton type="primary" block size="large" :disabled="action.disabled" @click="emit('start')">
                {{ t(action.key) }}
            </NButton>
        </div>
    </NModal>
</template>

<style scoped>
.step-card {
    width: min(340px, calc(100vw - 32px)); padding: 22px; border-radius: 16px; text-align: center;
    background: var(--theme-bg-elevated); color: var(--theme-text); box-shadow: 0 12px 40px rgb(0 0 0 / 0.25);
}
.step-kind {
    font-size: 0.75rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--primary-color);
}
.step-title { margin: 6px 0 10px; font-size: 1.2rem; font-weight: 700; }
.step-meta {
    display: flex; justify-content: center; flex-wrap: wrap; gap: 6px 16px; margin-bottom: 16px;
    color: var(--theme-text-soft); font-size: 0.9rem;
}
.step-diamonds { display: inline-flex; align-items: center; gap: 4px; }
.step-diamonds :deep(.n-icon) { color: #f2b705; }
</style>
