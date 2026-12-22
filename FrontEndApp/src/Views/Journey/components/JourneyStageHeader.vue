<script setup lang="ts">
import { computed } from 'vue';
import { NIcon } from 'naive-ui';
import { Checkmark24Filled, FastForward24Filled } from '@vicons/fluent';
import { useI18n } from 'vue-i18n';
import type { JourneyStage } from '../core/models';
import { stageArt } from './journeyArt';
import JourneyText from './JourneyText.vue';

// The card above a stage's steps (mirrors mobile `journey_stage_header.dart`): its book and number,
// title and summary, a finished badge, and on the current stage the skip-test button (emits skip;
// the path asks for confirmation). A stage with art shows it on the right, fading into the card so
// the text on the left stays readable.
const props = defineProps<{ stage: JourneyStage; bookTitle: string; current: boolean; done: boolean; canSkip: boolean }>();
const emit = defineEmits<{ skip: [] }>();
const { t } = useI18n();
const art = computed(() => stageArt(props.stage.key));
const label = computed(() => [props.bookTitle, t('journeyStageNumber', { number: props.stage.number })]
    .filter(Boolean).join('  •  '));
</script>

<template>
    <section class="stage-card" :class="{ current, done, 'has-art': art }" :aria-current="current ? 'step' : undefined">
        <img v-if="art" class="stage-art" :src="art" alt="" aria-hidden="true" loading="lazy" decoding="async" />
        <div class="stage-content">
            <div class="stage-top">
                <span class="stage-number">{{ label }}</span>
                <span v-if="done" class="stage-done">
                    <NIcon size="14" aria-hidden="true"><Checkmark24Filled /></NIcon>
                    {{ t('journeyStageFinished') }}
                </span>
            </div>
            <h3 class="stage-title">{{ stage.title }}</h3>
            <p v-if="stage.summary" class="stage-summary"><JourneyText :text="stage.summary" /></p>
            <button v-if="current && canSkip" type="button" class="stage-skip" @click="emit('skip')">
                <NIcon size="18" aria-hidden="true"><FastForward24Filled /></NIcon>
                {{ t('journeySkipTest') }}
            </button>
        </div>
    </section>
</template>

<style scoped>
.stage-card {
    /* Solid, so the art can fade into it. */
    --card-bg: var(--theme-bg-elevated, var(--theme-bg-soft));
    position: relative; overflow: hidden; border-radius: 20px;
    background: var(--card-bg); color: var(--theme-text);
}
.stage-card.current {
    --card-bg: color-mix(in srgb, var(--primary-color) 10%, var(--theme-bg-main));
}
.stage-art { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: right center; }
.stage-card.has-art::after {
    content: ''; position: absolute; inset: 0; pointer-events: none;
    background: linear-gradient(
        to right,
        var(--card-bg) 0%, var(--card-bg) 40%,
        color-mix(in srgb, var(--card-bg) 55%, transparent) 75%,
        color-mix(in srgb, var(--card-bg) 10%, transparent) 100%
    );
}
.stage-content { position: relative; z-index: 1; padding: 16px 18px 14px; }
.stage-card.has-art .stage-title, .stage-card.has-art .stage-summary { max-width: 70%; }
.stage-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.stage-number {
    font-size: 0.75rem; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase;
    color: var(--primary-color); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.stage-card.done .stage-number { color: #22a45d; }
.stage-done {
    display: inline-flex; align-items: center; gap: 4px; padding: 2px 10px; border-radius: 999px;
    background: #22a45d; color: #fff; font-size: 0.75rem; font-weight: 700; flex-shrink: 0;
}
.stage-title { margin: 6px 0 0; font-size: 1.5rem; font-weight: 800; line-height: 1.15; }
.stage-summary { margin: 8px 0 0; color: var(--theme-text-soft); line-height: 1.5; }
.stage-skip {
    display: inline-flex; align-items: center; gap: 6px; margin-top: 10px; padding: 0; border: 0;
    background: none; color: var(--primary-color); font-weight: 700; font-size: 0.95rem; cursor: pointer;
}
.stage-skip:hover { text-decoration: underline; }
.stage-skip:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 3px; border-radius: 4px; }
</style>
