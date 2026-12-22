<script setup lang="ts">
import { onMounted, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import { useJourneyStore } from '../../store/journeyStore';
import { useNavBadgesStore } from '../../store/navBadgesStore';
import BiblePassageModal from '../../components/BiblePassage/BiblePassageModal.vue';
import { provideJourneyVerses } from './useJourneyVerses';
import type { JourneyStage, JourneyStep } from './core/models';
import JourneyPath from './components/JourneyPath.vue';
import JourneyReading from './steps/JourneyReading.vue';
import JourneyMap from './steps/JourneyMap.vue';
import JourneyGame from './game/JourneyGame.vue';

// The Journey page (route /games): the Bible Journey path.
// A step plays in place of the path and returns to it when done.
type Active = { stage: JourneyStage; step: JourneyStep | null } | null;

const { t } = useI18n();
const journey = useJourneyStore();
const navBadges = useNavBadgesStore();
const active = shallowRef<Active>(null);
const preview = provideJourneyVerses();
const { selection, verses, state } = preview;

onMounted(() => {
    journey.start();
    // Visiting the page clears its nav dot for the next 10 hours.
    navBadges.markGamesVisited();
});

function openStep(stage: JourneyStage, step: JourneyStep) {
    if (journey.canPlay(stage, step)) active.value = { stage, step };
}
function openSkipTest(stage: JourneyStage) {
    if (journey.canSkip(stage)) active.value = { stage, step: null };
}
function close() {
    active.value = null;
    void journey.lives.refresh();
}
</script>

<template>
    <div class="journey-page">
        <div class="journey-body">
            <template v-if="active">
                <JourneyGame v-if="!active.step" :stage="active.stage" :step="null" @exit="close" />
                <JourneyMap v-else-if="active.step.kind === 'map'" :stage="active.stage" :step="active.step" @exit="close" />
                <JourneyReading v-else-if="active.step.kind === 'learn' || active.step.kind === 'lesson'" :stage="active.stage" :step="active.step" @exit="close" />
                <!-- Games, and kinds this version doesn't know (they show "needs a newer version", never a free finish). -->
                <JourneyGame v-else :stage="active.stage" :step="active.step" @exit="close" />
            </template>
            <JourneyPath v-show="!active" @open-step="openStep" @skip-test="openSkipTest" />
        </div>
        <BiblePassageModal
            :selection="selection"
            :verses="verses"
            :state="state"
            @close="preview.close"
            @retry="preview.retry"
        />
    </div>
</template>

<style scoped>
.journey-page { height: 100%; display: flex; flex-direction: column; overflow: hidden; }
.journey-body { flex: 1 1 0; min-height: 0; position: relative; }
</style>
