<script setup lang="ts">
import { Icon } from '@iconify/vue';
import { countLabel, type BibleQuestionSummary } from './bibleQuestions';

defineProps<{ question: BibleQuestionSummary }>();
</script>

<template>
    <div class="detail-meta">
        <span v-if="question.category" class="detail-category">{{ question.category }}</span>
        <span class="detail-count">
            <Icon icon="mdi:message-text-outline" /> {{ countLabel(question.answer_count, 'answer') }}
        </span>
    </div>
</template>

<style scoped>
.detail-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 12px; margin-top: 8px; }
.detail-category { font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--primary-color, #6f84ff); }
.detail-count { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 400; color: var(--theme-text-soft); }
</style>
