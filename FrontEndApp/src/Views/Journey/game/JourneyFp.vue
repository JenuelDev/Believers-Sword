<script setup lang="ts">
import { computed, ref } from 'vue';
import { NButton } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import { imagesOf, wordOf, type JourneyQuestion } from '../core/models';
import { fpLetters, fpTiles } from '../core/gameQueue';
import JourneyFpImages from './JourneyFpImages.vue';
import { useGameKeys } from './useGameKeys';

// An fp question (4 pictures, 1 word): the pictures, one slot per letter (a gap between words)
// and a pool of letter tiles. Filling the last slot checks the word; a wrong word is not revealed.
// Mirrors mobile `JourneyFpView`.
const props = defineProps<{ question: JourneyQuestion; answered: boolean; locked: boolean }>();
const emit = defineEmits<{ answer: [right: boolean] }>();
const { t } = useI18n();

const word = wordOf(props.question);
const letters = fpLetters(word);
const tiles = fpTiles(word);
/** The tile index in each slot. */
const slots = ref<(number | null)[]>(letters.map(() => null));
const result = ref<boolean | null>(null);

/** Slot indexes per word of the answer. */
const groups = (() => {
    let next = 0;
    return word.trim().split(/\s+/).map((part) => {
        const start = next;
        next += [...part].length;
        return Array.from({ length: next - start }, (_, i) => start + i).filter((i) => i < letters.length);
    });
})();

const isLocked = computed(() => props.answered || props.locked || result.value !== null);
const used = computed(() => new Set(slots.value.filter((tile): tile is number => tile !== null)));
const anyFilled = computed(() => used.value.size > 0);

function tapTile(tile: number) {
    if (isLocked.value || used.value.has(tile)) return;
    const slot = slots.value.indexOf(null);
    if (slot < 0) return;
    slots.value[slot] = tile;
    if (!slots.value.includes(null)) check();
}

function tapSlot(slot: number) {
    if (isLocked.value || slots.value[slot] === null) return;
    slots.value[slot] = null;
}

function clear() {
    if (isLocked.value) return;
    slots.value = letters.map(() => null);
}

function check() {
    const guess = slots.value.map((tile) => tiles[tile!]).join('');
    const right = guess === letters.join('');
    result.value = right;
    emit('answer', right);
}

useGameKeys((event) => {
    if (isLocked.value) return false;
    if (event.key === 'Backspace') {
        const last = slots.value.map((tile) => tile !== null).lastIndexOf(true);
        if (last >= 0) tapSlot(last);
        return true;
    }
    const letter = event.key.length === 1 ? event.key.toUpperCase() : '';
    if (!letter.trim()) return false;
    const tile = tiles.findIndex((value, index) => value === letter && !used.value.has(index));
    if (tile < 0) return false;
    tapTile(tile);
    return true;
});
</script>

<template>
    <div class="journey-question fp">
        <JourneyFpImages :images="imagesOf(question)" />
        <p class="fp-hint">{{ t('journeyFpHint') }}</p>

        <div class="fp-slots" :data-result="result === null ? undefined : String(result)">
            <div v-for="(group, g) in groups" :key="g" class="fp-word">
                <button
                    v-for="slot in group"
                    :key="slot"
                    type="button"
                    class="fp-slot"
                    :class="{ filled: slots[slot] !== null }"
                    :disabled="isLocked || slots[slot] === null"
                    @click="tapSlot(slot)"
                >{{ slots[slot] === null ? '' : tiles[slots[slot]!] }}</button>
            </div>
        </div>

        <div class="fp-tiles">
            <button
                v-for="(letter, index) in tiles"
                :key="index"
                type="button"
                class="fp-tile"
                :class="{ used: used.has(index) }"
                :disabled="isLocked || used.has(index)"
                @click="tapTile(index)"
            >{{ letter }}</button>
        </div>

        <NButton quaternary size="small" class="fp-clear" :focusable="false" :disabled="isLocked || !anyFilled" @click="clear">
            {{ t('journeyFpClear') }}
        </NButton>
    </div>
</template>

<style scoped src="./journeyQuestion.css"></style>
<style scoped>
.fp { align-items: center; }
.fp-hint { margin: 0; text-align: center; font-size: 0.85rem; color: var(--theme-text-soft); }
.fp-slots { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px 18px; }
.fp-word { display: flex; gap: 6px; }
.fp-slot {
    width: 2.4rem; height: 2.9rem; display: grid; place-items: center; padding: 0;
    border-radius: 10px; border: 1px solid var(--theme-border); background: var(--theme-bg-soft);
    color: var(--theme-text); font-size: 1.2rem; font-weight: 800; cursor: default; transition: all 0.15s;
}
.fp-slot.filled {
    border: 2px solid var(--primary-color); cursor: pointer;
    background: color-mix(in srgb, var(--primary-color) 12%, transparent);
}
.fp-slot:disabled { cursor: default; }
.fp-slots[data-result='true'] .fp-slot { border: 2px solid #22a45d; color: #22a45d; background: rgb(34 164 93 / 0.12); }
.fp-slots[data-result='false'] .fp-slot { border: 2px solid #ef4444; color: #ef4444; background: rgb(239 68 68 / 0.12); }
.fp-tiles { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; max-width: 420px; }
.fp-tile {
    width: 2.75rem; height: 3rem; padding: 0; border: 0; border-radius: 10px; cursor: pointer;
    background: var(--primary-color); color: var(--primary-foreground, #fff);
    font-size: 1.15rem; font-weight: 700; box-shadow: 0 2px 6px rgb(0 0 0 / 0.15); transition: all 0.15s;
}
.fp-tile:hover:not(:disabled) { filter: brightness(1.08); }
.fp-tile.used { opacity: 0.25; background: var(--theme-bg-soft); color: var(--theme-text-soft); box-shadow: none; cursor: default; }
.fp-tile:disabled:not(.used) { cursor: default; }
.fp-tile:focus-visible, .fp-slot:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
</style>
