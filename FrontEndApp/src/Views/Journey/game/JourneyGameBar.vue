<script setup lang="ts">
import { computed } from 'vue';
import { NButton } from 'naive-ui';
import { useI18n } from 'vue-i18n';

// The game's top bar: an X that asks before leaving, the progress (questions answered right of
// all) and the energy left. Mirrors mobile `journey_game_bar.dart`.
const props = defineProps<{ current: number; total: number; lives: number; label?: string }>();
const emit = defineEmits<{ quit: [] }>();
const { t } = useI18n();

const percent = computed(() => props.total > 0 ? Math.min(100, Math.round((props.current / props.total) * 100)) : 0);
</script>

<template>
    <div class="game-bar">
        <NButton quaternary circle size="small" :focusable="false" :aria-label="t('journeyQuit')" @click="emit('quit')">
            <span class="game-bar-x" aria-hidden="true">&times;</span>
        </NButton>
        <div class="game-bar-progress">
            <div
                class="game-bar-track"
                role="progressbar"
                :aria-valuenow="current"
                aria-valuemin="0"
                :aria-valuemax="total"
            >
                <div class="game-bar-fill" :style="{ width: `${percent}%` }" />
            </div>
            <span class="game-bar-count">{{ t('journeyQuestionProgress', { current, total }) }}</span>
        </div>
        <span class="game-bar-hearts" :data-empty="lives <= 0">
            <span aria-hidden="true">&#10084;</span> {{ lives }}
        </span>
    </div>
    <p v-if="label" class="game-bar-label">{{ label }}</p>
</template>

<style scoped>
.game-bar { display: flex; align-items: center; gap: 12px; }
.game-bar-x { font-size: 1.35rem; line-height: 1; }
.game-bar-progress { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; }
.game-bar-track { flex: 1; height: 8px; border-radius: 4px; overflow: hidden; background: var(--theme-bg-soft); }
.game-bar-fill { height: 100%; border-radius: 4px; background: #22a45d; transition: width 0.3s ease; }
.game-bar-count { font-size: 0.8rem; color: var(--theme-text-soft); white-space: nowrap; }
.game-bar-hearts { font-size: 0.9rem; font-weight: 700; color: #ef4444; white-space: nowrap; }
.game-bar-hearts[data-empty='true'] { color: var(--theme-text-soft); }
.game-bar-label {
    margin: 10px 0 0; font-size: 0.75rem; font-weight: 600; letter-spacing: 0.04em;
    text-transform: uppercase; color: var(--theme-text-soft);
}
</style>
