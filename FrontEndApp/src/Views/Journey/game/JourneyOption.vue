<script setup lang="ts">
import { computed } from 'vue';
import { NButton } from 'naive-ui';

// An answer option of a qa or tf question, styled like the Practice game answer buttons.
// After the answer: the picked one turns green or red, the right one is shown, the rest dim.
import type { JourneyOptionState } from './optionState';

const props = defineProps<{ label: string; badge: string; state: JourneyOptionState; disabled?: boolean }>();
const emit = defineEmits<{ pick: [] }>();

const look = computed(() => {
    switch (props.state) {
        case 'rightPicked': case 'rightShown': return { type: 'success' as const };
        case 'wrongPicked': return { type: 'error' as const };
        default: return { secondary: true };
    }
});
</script>

<template>
    <NButton
        block
        size="large"
        class="journey-option"
        :class="{ dimmed: state === 'dimmed', shown: state === 'rightShown' }"
        :focusable="false"
        v-bind="look"
        :disabled="disabled || state !== 'idle'"
        @click="emit('pick')"
    >
        <span class="journey-option-badge" aria-hidden="true">{{ badge }}</span>
        <span class="journey-option-label">{{ label }}</span>
        <span v-if="state === 'rightPicked'" class="journey-option-mark" aria-hidden="true">&#10003;</span>
        <span v-else-if="state === 'wrongPicked'" class="journey-option-mark" aria-hidden="true">&#10005;</span>
    </NButton>
</template>

<style scoped>
.journey-option {
    justify-content: flex-start;
    height: auto;
    min-height: 2.75rem;
    padding-top: 0.6rem;
    padding-bottom: 0.6rem;
    text-align: left;
}
.journey-option :deep(.n-button__content) { white-space: normal; width: 100%; display: flex; align-items: center; gap: 12px; }
/* Answered options are disabled; keep the result colors readable. */
.journey-option:not(.dimmed) { opacity: 1 !important; }
.journey-option.dimmed { opacity: 0.4; }
.journey-option.shown :deep(.n-button__content) { font-weight: 600; }
.journey-option-badge {
    flex: none; width: 1.6rem; height: 1.6rem; display: grid; place-items: center; border-radius: 6px;
    font-size: 0.8rem; font-weight: 700; background: rgb(127 127 127 / 0.15);
}
.journey-option-label { flex: 1; min-width: 0; }
.journey-option-mark { flex: none; font-weight: 700; }
</style>
