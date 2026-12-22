<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import HallOfFame from './HallOfFame.vue';
import JourneyHallOfFame from './JourneyHallOfFame.vue';

// The Hall of Fame tab: a Streaks | Journey switch over the two boards.
const { t } = useI18n();
const board = ref<'streaks' | 'journey'>('streaks');
</script>

<template>
    <div class="fame-section">
        <div class="achievement-filters fame-boards" role="group" :aria-label="t('hallOfFameTab')">
            <button type="button" :aria-pressed="board === 'streaks'" @click="board = 'streaks'">{{ t('journeyFameStreaks') }}</button>
            <button type="button" :aria-pressed="board === 'journey'" @click="board = 'journey'">{{ t('journeyFameJourney') }}</button>
        </div>
        <HallOfFame v-if="board === 'streaks'" />
        <JourneyHallOfFame v-else />
    </div>
</template>

<style scoped>
.fame-boards { width: min(100%, 42rem); margin: 0 auto .75rem; box-sizing: border-box; }
</style>
