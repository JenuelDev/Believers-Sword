<script setup lang="ts">
import { computed, ref } from 'vue';
import { optionsOf, promptOf, type JourneyQuestion } from '../core/models';
import { qaIsRight } from '../core/gameQueue';
import JourneyText from '../components/JourneyText.vue';
import JourneyOption from './JourneyOption.vue';
import { optionState } from './optionState';
import { useGameKeys } from './useGameKeys';

// A qa question: the prompt and its options (not shuffled: the answer is an index). Clicking an
// option, or pressing its number, answers. Mirrors mobile `JourneyQaView`.
const props = defineProps<{ question: JourneyQuestion; answered: boolean; locked: boolean }>();
const emit = defineEmits<{ answer: [right: boolean] }>();

const picked = ref<number | null>(null);
const options = computed(() => optionsOf(props.question));

function pick(index: number) {
    if (props.answered || props.locked || picked.value !== null || index >= options.value.length) return;
    picked.value = index;
    emit('answer', qaIsRight(props.question, index));
}

useGameKeys((event) => {
    if (!/^[1-9]$/.test(event.key) || props.answered || props.locked) return false;
    pick(Number(event.key) - 1);
    return true;
});
</script>

<template>
    <div class="journey-question">
        <div class="journey-prompt">
            <JourneyText :text="promptOf(question)" />
        </div>
        <div class="journey-options">
            <JourneyOption
                v-for="(option, index) in options"
                :key="index"
                :label="option"
                :badge="String(index + 1)"
                :state="optionState(answered, picked === index, qaIsRight(question, index))"
                :disabled="locked"
                @pick="pick(index)"
            />
        </div>
    </div>
</template>

<style scoped src="./journeyQuestion.css"></style>
