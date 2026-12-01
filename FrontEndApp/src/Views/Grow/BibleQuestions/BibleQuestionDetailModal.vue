<script setup lang="ts">
import { NModal } from 'naive-ui';
import type { BibleQuestionSummary } from './bibleQuestions';
import BibleQuestionDetail from './BibleQuestionDetail.vue';
import BibleQuestionMeta from './BibleQuestionMeta.vue';

// Shared question dialog for desktop and web.
defineProps<{ question: BibleQuestionSummary | null }>();
const emit = defineEmits<{ (event: 'close'): void }>();
</script>

<template>
    <NModal
        :show="question !== null"
        preset="card"
        :title="question?.question ?? ''"
        class="bible-question-modal"
        style="width: min(760px, 94vw); max-height: min(85vh, 900px)"
        content-style="overflow-y: auto; min-height: 0; overscroll-behavior: contain; border-top: 1px solid var(--theme-border)"
        :bordered="false"
        @update:show="value => { if (!value) emit('close'); }"
    >
        <template #header>
            <div v-if="question" class="question-heading">
                <span>{{ question.question }}</span>
                <BibleQuestionMeta :question="question" />
            </div>
        </template>
        <BibleQuestionDetail v-if="question" :question="question" />
    </NModal>
</template>

<style scoped>
.question-heading { line-height: 1.35; overflow-wrap: anywhere; }
</style>
