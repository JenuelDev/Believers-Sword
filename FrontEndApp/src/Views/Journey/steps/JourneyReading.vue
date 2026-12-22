<script setup lang="ts">
import { computed } from 'vue';
import { NIcon } from 'naive-ui';
import { Lightbulb24Regular } from '@vicons/fluent';
import { useI18n } from 'vue-i18n';
import { bibleBooks } from '../../../util/books';
import type { JourneyStage, JourneyStep } from '../core/models';
import JourneyText from '../components/JourneyText.vue';
import JourneyStepFrame from './JourneyStepFrame.vue';

// A `learn` step (a short summary of the passages) or a `lesson` step (2 to 4 takeaways, each
// with its verse). Mirrors mobile journey_reading_screen.dart.
const props = defineProps<{ stage: JourneyStage; step: JourneyStep }>();
const emit = defineEmits<{ exit: [] }>();
const { t } = useI18n();

const isLesson = computed(() => props.step.kind === 'lesson');
const bookTitle = computed(() => bibleBooks.find((b) => b.book_number === props.stage.book_number)?.title ?? '');
const passages = computed(() =>
    props.step.passages.map((p) => String(p).trim()).filter(Boolean).map((p) => `${bookTitle.value} ${p}`.trim()));

const paragraphs = computed(() => {
    const body = props.step.payload?.body;
    if (typeof body !== 'string') return [];
    return body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
});

const str = (value: unknown) => (value == null ? '' : String(value)).trim();
const lessons = computed(() => {
    const raw = props.step.payload?.lessons;
    if (!Array.isArray(raw)) return [];
    return raw
        .filter((item) => item && typeof item === 'object' && !Array.isArray(item))
        .map((item) => ({ title: str(item.title), body: str(item.body), ref: str(item.ref) }));
});
</script>

<template>
    <JourneyStepFrame
        :stage="stage"
        :step="step"
        :label="isLesson ? t('journeyContinue') : t('journeyDoneReading')"
        @exit="emit('exit')"
    >
        <h1 class="reading-title">{{ step.title }}</h1>
        <p v-if="!isLesson && passages.length" class="reading-passages">{{ passages.join(', ') }}</p>
        <div v-if="isLesson" class="lessons">
            <article v-for="(lesson, index) in lessons" :key="index" class="lesson-card">
                <span class="lesson-icon" aria-hidden="true"><NIcon size="20"><Lightbulb24Regular /></NIcon></span>
                <div class="lesson-main">
                    <h2 v-if="lesson.title" class="lesson-title">{{ lesson.title }}</h2>
                    <p v-if="lesson.body" class="reading-body"><JourneyText :text="lesson.body" /></p>
                    <p v-if="lesson.ref" class="lesson-ref"><JourneyText :text="lesson.ref" /></p>
                </div>
            </article>
        </div>
        <div v-else>
            <p v-for="(paragraph, index) in paragraphs" :key="index" class="reading-body"><JourneyText :text="paragraph" /></p>
        </div>
    </JourneyStepFrame>
</template>

<style scoped>
.reading-title { margin: 0; font-size: 1.6rem; font-weight: 700; line-height: 1.3; }
.reading-passages { margin: 6px 0 0; font-weight: 600; color: var(--primary-color); }
.lessons, .reading-passages + div, .reading-title + div { margin-top: 20px; }
.reading-body { margin: 0 0 16px; font-size: 17.5px; line-height: 1.7; }
.lesson-card {
    display: flex; gap: 14px; align-items: flex-start; margin-bottom: 14px; padding: 16px; border-radius: 14px;
    border: 1px solid var(--theme-border); background: var(--theme-bg-soft);
}
.lesson-icon {
    flex: 0 0 auto; width: 36px; height: 36px; display: grid; place-items: center; border-radius: 999px;
    color: #1e9bd7; background: rgb(30 155 215 / 0.18);
}
.lesson-main { flex: 1; min-width: 0; }
.lesson-title { margin: 0 0 6px; font-size: 1.1rem; font-weight: 700; }
.lesson-main .reading-body { margin-bottom: 8px; }
.lesson-ref { margin: 0; color: var(--theme-text-soft); }
</style>
