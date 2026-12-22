<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { NButton, NIcon, NSpin, useDialog } from 'naive-ui';
import { ChevronRight24Regular } from '@vicons/fluent';
import { useI18n } from 'vue-i18n';
import { useJourneyStore } from '../../../store/journeyStore';
import { bibleBooks } from '../../../util/books';
import { skipTestQuestions, type JourneyStage, type JourneyStep } from '../core/models';
import {
    nodeSize, PATH_HALO, PATH_LANE, PATH_NEXT_NODE, pillSide, stageLayout, type PathPoint, type StageLayout,
} from './journeyPath';
import JourneyStatusBar from './JourneyStatusBar.vue';
import JourneyStageHeader from './JourneyStageHeader.vue';
import JourneyStepNode from './JourneyStepNode.vue';
import JourneyStepDialog from './JourneyStepDialog.vue';

// The Journey path (mirrors mobile `journey_path_view.dart`): the status bar, then each stage's card
// (naming its book) with its round step nodes down a wave joined by one curved line (solid where
// finished, dotted ahead) and a "Continue" pill beside the step to play. A node opens a small card;
// starting it emits open-step. The current stage can be skipped with a test (emits skip-test after a confirm).
const emit = defineEmits<{ 'open-step': [stage: JourneyStage, step: JourneyStep]; 'skip-test': [stage: JourneyStage] }>();
const { t } = useI18n();
const journey = useJourneyStore();
const dialog = useDialog();

const bookTitle = (book: number) => bibleBooks.find((b) => b.book_number === book)?.title ?? '';
const isCurrent = (stage: JourneyStage) => journey.current?.id === stage.id;

// Each stage's lane: node centres, the curved links and the end flag (see journeyPath.ts).
const layouts = computed(() => new Map<number, StageLayout>(journey.stages.map((stage) => [
    stage.id,
    stageLayout(stage.steps.map((step) => journey.stateOf(stage, step)), journey.isStageDone(stage.id)),
])));
const layoutOf = (stage: JourneyStage) => layouts.value.get(stage.id) ?? stageLayout([], false);
/** Places a node with its face centred on `point`. */
const placeOf = (point: PathPoint) => {
    const size = nodeSize(point.state);
    return { left: `${point.x - size / 2}px`, top: `${point.y - size / 2}px` };
};
/** Puts the "Continue" pill beside the step to play at `point`, on the side with more room. */
const PILL_GAP = PATH_NEXT_NODE / 2 + PATH_HALO + 8;
const pillOf = (point: PathPoint) => pillSide(point.x) === 'right'
    ? { left: `${point.x + PILL_GAP}px`, top: `${point.y}px` }
    : { right: `${PATH_LANE - point.x + PILL_GAP}px`, top: `${point.y}px` };

const selected = shallowRef<{ stage: JourneyStage; step: JourneyStep } | null>(null);
const selectedState = computed(() => selected.value ? journey.stateOf(selected.value.stage, selected.value.step) : 'locked');
function select(stage: JourneyStage, step: JourneyStep) {
    selected.value = { stage, step };
}
function start() {
    const chosen = selected.value;
    // A second click lands after the card has closed: ignore it.
    if (!chosen || journey.stateOf(chosen.stage, chosen.step) === 'locked') return;
    selected.value = null;
    emit('open-step', chosen.stage, chosen.step);
}

let confirming = false;
function confirmSkip(stage: JourneyStage) {
    if (confirming || !journey.canSkip(stage)) return;
    confirming = true;
    const count = skipTestQuestions(stage).length;
    dialog.warning({
        title: t('journeySkipTestTitle'),
        content: t('journeySkipTestBody', { count }, count),
        positiveText: t('journeySkipTestStart'),
        negativeText: t('journeyStay'),
        onPositiveClick: () => {
            if (journey.canSkip(stage)) emit('skip-test', stage);
        },
        onAfterLeave: () => { confirming = false; },
    });
}

const loadingMore = ref(false);
const retrying = ref(false);
async function loadMore() {
    if (loadingMore.value) return;
    loadingMore.value = true;
    try {
        await journey.loadMore();
    } finally {
        loadingMore.value = false;
    }
}
async function retry() {
    if (retrying.value) return;
    retrying.value = true;
    try {
        await journey.refresh();
    } finally {
        retrying.value = false;
    }
}

// The first time the path shows, bring the step to play to the middle (or the current stage's card
// to the top when no step is next, as when only the skip test is left).
const root = shallowRef<HTMLElement | null>(null);
const stageEls = new Map<number, Element>();
const setStageEl = (id: number, el: unknown) => {
    if (el instanceof Element) stageEls.set(id, el);
    else stageEls.delete(id);
};
// In a window (or phone browser) narrower than the lane, the lanes scale down instead of cutting
// off their side nodes. `zoom` scales layout too, so taps and scrolling still line up.
const laneZoom = ref(1);
let resize: ResizeObserver | null = null;
onMounted(() => {
    const box = root.value;
    if (!box || typeof ResizeObserver === 'undefined') return;
    resize = new ResizeObserver(() => {
        laneZoom.value = Math.min(1, (box.clientWidth - 32) / PATH_LANE);
    });
    resize.observe(box);
});
onBeforeUnmount(() => resize?.disconnect());

let scrolled = false;
watch(() => [journey.isLoaded, journey.current?.id] as const, async ([loaded, id]) => {
    if (scrolled || !loaded || id == null) return;
    await nextTick();
    const box = root.value;
    const el = stageEls.get(id);
    // Hidden (another tab is showing): try again when something changes.
    if (!box || !el || box.clientHeight === 0) return;
    scrolled = true;
    const boxTop = box.getBoundingClientRect().top;
    const next = el.querySelector('.path-node.is-next');
    if (next) {
        const rect = next.getBoundingClientRect();
        box.scrollTop += rect.top - boxTop - (box.clientHeight - rect.height) / 2;
    } else {
        box.scrollTop += el.getBoundingClientRect().top - boxTop - 16;
    }
}, { immediate: true, flush: 'post' });
</script>

<template>
    <div ref="root" class="journey-path">
        <div class="path-column">
            <JourneyStatusBar />

            <div v-if="!journey.isLoaded || (journey.refreshing && !journey.stages.length)" class="path-state" role="status">
                <NSpin size="medium" />
                <span>{{ t('journeyLoading') }}</span>
            </div>

            <div v-else-if="!journey.stages.length && !journey.published" class="path-state">
                <span>{{ t('journeyMoreComing') }}</span>
            </div>

            <div v-else-if="!journey.stages.length" class="path-state">
                <span>{{ t('journeyEmpty') }}</span>
                <NButton type="primary" :loading="retrying" @click="retry">{{ t('journeyRetry') }}</NButton>
            </div>

            <template v-else>
                <div
                    v-for="stage in journey.stages"
                    :key="stage.id"
                    :ref="(el) => setStageEl(stage.id, el)"
                    class="path-stage"
                >
                    <JourneyStageHeader
                        :stage="stage"
                        :book-title="bookTitle(stage.book_number)"
                        :current="isCurrent(stage)"
                        :done="journey.isStageDone(stage.id)"
                        :can-skip="journey.canSkip(stage)"
                        @skip="confirmSkip(stage)"
                    />
                    <div
                        v-if="stage.steps.length"
                        class="path-steps"
                        :style="{ width: `${PATH_LANE}px`, height: `${layoutOf(stage).height}px`, zoom: laneZoom }"
                    >
                        <svg class="path-links" :width="PATH_LANE" :height="layoutOf(stage).height" aria-hidden="true">
                            <path
                                v-for="(link, i) in layoutOf(stage).links"
                                :key="i"
                                :d="link.d"
                                :class="{ done: link.done }"
                            />
                        </svg>
                        <div
                            v-for="(step, index) in stage.steps"
                            :key="step.id"
                            class="path-node"
                            :class="{ 'is-next': layoutOf(stage).nodes[index].state === 'next' }"
                            :style="placeOf(layoutOf(stage).nodes[index])"
                        >
                            <JourneyStepNode
                                :step="step"
                                :state="layoutOf(stage).nodes[index].state"
                                @select="select(stage, step)"
                            />
                        </div>
                        <div class="path-node" :style="placeOf(layoutOf(stage).flag)">
                            <JourneyStepNode :state="layoutOf(stage).flag.state" :label="stage.title" />
                        </div>
                        <template v-for="(node, index) in layoutOf(stage).nodes" :key="`pill-${index}`">
                            <button
                                v-if="node.state === 'next'"
                                type="button"
                                class="path-pill"
                                :style="pillOf(node)"
                                tabindex="-1"
                                aria-hidden="true"
                                @click="select(stage, stage.steps[index])"
                            >
                                <span class="path-pill-text">{{ t(index === 0 ? 'journeyStart' : 'journeyContinue') }}</span>
                                <NIcon size="18" aria-hidden="true"><ChevronRight24Regular /></NIcon>
                            </button>
                        </template>
                    </div>
                </div>

                <div class="path-end">
                    <NButton v-if="journey.hasMoreStages" secondary type="primary" :loading="loadingMore" @click="loadMore">
                        {{ t('journeyLoadMore') }}
                    </NButton>
                    <span v-else>{{ t('journeyMoreComing') }}</span>
                </div>
            </template>
        </div>

        <JourneyStepDialog
            :step="selected?.step ?? null"
            :state="selectedState"
            @start="start"
            @close="selected = null"
        />
    </div>
</template>

<style scoped>
.journey-path { height: 100%; overflow-y: auto; color: var(--theme-text); }
.path-column {
    max-width: 640px; margin: 0 auto; padding: 16px 16px 48px; display: flex; flex-direction: column; gap: 12px;
}
.path-state {
    display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 48px 16px;
    text-align: center; color: var(--theme-text-soft);
}
.path-stage { display: flex; flex-direction: column; gap: 4px; }
.path-steps { position: relative; margin: 8px auto 12px; }
.path-links { position: absolute; inset: 0; overflow: visible; }
.path-links path {
    /* Ahead: round dots (zero-length dashes with round caps). */
    fill: none; stroke-width: 5; stroke-linecap: round; stroke-dasharray: 0 11;
    stroke: color-mix(in srgb, var(--theme-text) 20%, var(--theme-bg-main));
}
.path-links path.done { stroke-dasharray: none; stroke: color-mix(in srgb, #22a45d 55%, white); }
.path-node { position: absolute; }
.path-pill {
    position: absolute; translate: 0 -50%; display: inline-flex; align-items: center; gap: 2px; height: 36px;
    max-width: 150px; padding: 0 10px 0 16px; border: 0; border-radius: 999px;
    background: color-mix(in srgb, var(--primary-color) 12%, transparent); color: var(--primary-color);
    font-weight: 700; cursor: pointer;
}
.path-pill-text { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.path-pill:hover { background: color-mix(in srgb, var(--primary-color) 18%, transparent); }
.path-end { display: flex; justify-content: center; padding: 16px 0; color: var(--theme-text-soft); text-align: center; }
</style>
