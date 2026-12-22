<script setup lang="ts">
import { computed } from 'vue';
import { NButton } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import type { JourneyQuestion } from '../core/models';
import { parseVerseRef } from '../core/tokens';
import { refLabel, useJourneyVerse } from '../useJourneyVerses';
import JourneyText from '../components/JourneyText.vue';

// The panel under a just-answered question: right or wrong, what happens next ([note]), the
// explanation, the proof verse and Continue. Mirrors mobile `JourneyFeedbackPanel`.
const props = defineProps<{ question: JourneyQuestion; right: boolean; note?: string | null; busy?: boolean }>();
const emit = defineEmits<{ continue: [] }>();
const { t } = useI18n();
const openVerse = useJourneyVerse();

const explanation = computed(() => {
    const value = props.question.payload.explanation;
    return typeof value === 'string' ? value.trim() : '';
});
const proof = computed(() => {
    const value = props.question.payload.proof;
    return typeof value === 'string' ? parseVerseRef(value) : null;
});
</script>

<template>
    <div class="feedback" :data-right="right" role="status" aria-live="polite">
        <div class="feedback-head">
            <span class="feedback-icon" aria-hidden="true">{{ right ? '✓' : '✕' }}</span>
            <span>{{ right ? t('journeyCorrect') : t('journeyWrong') }}</span>
        </div>
        <p v-if="note" class="feedback-note">{{ note }}</p>
        <div v-if="explanation || proof" class="feedback-body">
            <p v-if="explanation" class="feedback-explanation"><JourneyText :text="explanation" /></p>
            <button v-if="proof" type="button" class="feedback-proof" @click="openVerse(proof)">
                <span aria-hidden="true">&#128214;</span> {{ t('journeyProof', { reference: refLabel(proof) }) }}
            </button>
        </div>
        <NButton
            block
            size="large"
            :type="right ? 'success' : 'error'"
            :disabled="busy"
            :loading="busy"
            @click="emit('continue')"
        >{{ t('journeyContinue') }}</NButton>
    </div>
</template>

<style scoped>
.feedback {
    padding: 16px; border-radius: 16px; border: 1px solid var(--theme-border); border-top: 3px solid #22a45d;
    background: var(--theme-bg-elevated); box-shadow: 0 -4px 16px rgb(0 0 0 / 0.08);
    display: flex; flex-direction: column; gap: 10px;
}
.feedback[data-right='false'] { border-top-color: #ef4444; }
.feedback-head { display: flex; align-items: center; gap: 8px; font-weight: 700; color: #22a45d; }
.feedback[data-right='false'] .feedback-head { color: #ef4444; }
.feedback-icon {
    width: 1.4rem; height: 1.4rem; display: grid; place-items: center; border-radius: 999px;
    font-size: 0.8rem; color: #fff; background: #22a45d;
}
.feedback[data-right='false'] .feedback-icon { background: #ef4444; }
.feedback-note { margin: -4px 0 0 2rem; font-size: 0.85rem; color: var(--theme-text-soft); }
.feedback-body {
    max-height: 30vh; overflow-y: auto; padding: 12px; border-radius: 10px;
    border: 1px solid var(--theme-border); background: var(--theme-bg-soft);
    display: flex; flex-direction: column; gap: 8px; font-size: 0.9rem; line-height: 1.5; color: var(--theme-text);
}
.feedback-explanation { margin: 0; }
.feedback-proof {
    align-self: flex-start; padding: 0; border: 0; background: none; cursor: pointer;
    color: var(--primary-color); font: inherit; font-weight: 600;
}
.feedback-proof:hover { text-decoration: underline; }
.feedback-proof:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; border-radius: 2px; }
</style>
