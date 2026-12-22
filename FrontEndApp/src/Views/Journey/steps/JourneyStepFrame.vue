<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import { NButton, NIcon, useMessage } from 'naive-ui';
import { ArrowLeft24Regular } from '@vicons/fluent';
import { useI18n } from 'vue-i18n';
import { useJourneyStore, type JourneyFinish } from '../../../store/journeyStore';
import type { JourneyStage, JourneyStep } from '../core/models';
import JourneyFinishDialog from '../components/JourneyFinishDialog.vue';

// Shared layout of a reading or map step: a top bar (back + kind label), a scrolling body and a
// sticky bottom button that finishes the step once, shows the reward when there is one, then exits.
const props = defineProps<{ stage: JourneyStage; step: JourneyStep; label: string }>();
const emit = defineEmits<{ exit: [] }>();
const { t } = useI18n();
const message = useMessage();
const journey = useJourneyStore();

const busy = ref(false);
const finish = shallowRef<JourneyFinish | null>(null);

const kindLabel = computed(() => {
    switch (props.step.kind) {
        case 'lesson': return t('journeyKindLesson');
        case 'map': return t('journeyKindMap');
        default: return t('journeyKindLearn');
    }
});

function done() {
    // Stays busy: the step is recorded, so a second click can't record it again.
    if (busy.value) return;
    busy.value = true;
    const result = journey.finishStep(props.stage, props.step);
    if (result) {
        finish.value = result;
        return;
    }
    message.error(t('journeySaveFailed'));
    emit('exit');
}
</script>

<template>
    <div class="step-frame">
        <header class="step-bar">
            <button type="button" class="step-back" :aria-label="t('journeyBack')" @click="emit('exit')">
                <NIcon size="20"><ArrowLeft24Regular /></NIcon>
                <span>{{ t('journeyBack') }}</span>
            </button>
            <span class="step-kind">{{ kindLabel }}</span>
        </header>
        <div class="step-scroll">
            <div class="step-content">
                <slot />
            </div>
        </div>
        <footer class="step-footer">
            <NButton type="primary" size="large" block :disabled="busy" :loading="busy && !finish" @click="done">{{ label }}</NButton>
        </footer>
        <JourneyFinishDialog v-if="finish" :finish="finish" :stage="stage" @close="emit('exit')" />
    </div>
</template>

<style scoped>
.step-frame { height: 100%; display: flex; flex-direction: column; color: var(--theme-text); }
.step-bar {
    flex: 0 0 auto; display: flex; align-items: center; gap: 12px; padding: 8px 16px;
    border-bottom: 1px solid var(--theme-border);
}
.step-back {
    display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; border: 0; border-radius: 8px;
    background: none; color: var(--theme-text); font: inherit; font-weight: 600; cursor: pointer;
}
.step-back:hover { background: var(--theme-bg-soft); }
.step-back:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
.step-kind { font-weight: 700; color: var(--theme-text-soft); }
.step-scroll { flex: 1 1 0; min-height: 0; overflow-y: auto; }
.step-content { max-width: 720px; margin: 0 auto; padding: 20px 20px 24px; }
.step-footer {
    flex: 0 0 auto; position: sticky; bottom: 0; padding: 12px 20px 16px;
    border-top: 1px solid var(--theme-border); background: var(--theme-bg-elevated);
}
.step-footer :deep(.n-button) { max-width: 680px; margin: 0 auto; display: flex; }
</style>
