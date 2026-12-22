<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { promptOf, type JourneyQuestion } from '../core/models';
import { tfIsRight } from '../core/gameQueue';
import JourneyText from '../components/JourneyText.vue';
import JourneyOption from './JourneyOption.vue';
import { optionState } from './optionState';
import { useGameKeys } from './useGameKeys';

// A tf question: the statement and True / False (keys T and F). Mirrors mobile `JourneyTfView`.
const props = defineProps<{ question: JourneyQuestion; answered: boolean; locked: boolean }>();
const emit = defineEmits<{ answer: [right: boolean] }>();
const { t } = useI18n();

const picked = ref<boolean | null>(null);

function pick(value: boolean) {
    if (props.answered || props.locked || picked.value !== null) return;
    picked.value = value;
    emit('answer', tfIsRight(props.question, value));
}

useGameKeys((event) => {
    const key = event.key.toLowerCase();
    if ((key !== 't' && key !== 'f') || props.answered || props.locked) return false;
    pick(key === 't');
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
                v-for="value in [true, false]"
                :key="String(value)"
                :label="value ? t('journeyTrue') : t('journeyFalse')"
                :badge="value ? 'T' : 'F'"
                :state="optionState(answered, picked === value, tfIsRight(question, value))"
                :disabled="locked"
                @pick="pick(value)"
            />
        </div>
    </div>
</template>

<style scoped src="./journeyQuestion.css"></style>
