<script setup lang="ts">
import { computed } from 'vue';
import { parseJourneyText } from '../core/tokens';
import { refLabel, useJourneyVerse } from '../useJourneyVerses';

// Journey text: plain words with `{{book:chapter:verse}}` tokens shown as buttons
// ("Genesis 1:3") that open the verses.
const props = defineProps<{ text: string }>();
const openVerse = useJourneyVerse();
const parts = computed(() => parseJourneyText(props.text ?? ''));
</script>

<template>
    <span class="journey-text">
        <template v-for="(part, index) in parts" :key="index">
            <button
                v-if="part.ref"
                type="button"
                class="journey-ref"
                @click.stop="openVerse(part.ref)"
            >({{ refLabel(part.ref) }})</button>
            <template v-else>{{ part.text }}</template>
        </template>
    </span>
</template>

<style scoped>
.journey-text { white-space: pre-line; }
.journey-ref {
    display: inline;
    padding: 0;
    border: 0;
    background: none;
    color: var(--primary-color);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
}
.journey-ref:hover { text-decoration: underline; }
.journey-ref:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; border-radius: 2px; }
</style>
