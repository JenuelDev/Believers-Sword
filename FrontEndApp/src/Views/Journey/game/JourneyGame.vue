<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue';
import { NButton, NSpin, useDialog, useMessage } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import correctSoundUrl from '../../../assets/sounds/correct.mp3';
import wrongSoundUrl from '../../../assets/sounds/wrong.mp3';
import { playSound } from '../../../store/games/sound';
import { useJourneyStore, type JourneyFinish } from '../../../store/journeyStore';
import { playableQuestions, skipTestQuestions, type JourneyStage, type JourneyStep } from '../core/models';
import { JourneyGameQueue } from '../core/gameQueue';
import JourneyFinishDialog from '../components/JourneyFinishDialog.vue';
import JourneyGameBar from './JourneyGameBar.vue';
import JourneyQa from './JourneyQa.vue';
import JourneyTf from './JourneyTf.vue';
import JourneyFp from './JourneyFp.vue';
import JourneyFeedback from './JourneyFeedback.vue';
import JourneyNoEnergy from './JourneyNoEnergy.vue';
import { useGameKeys } from './useGameKeys';

// Plays a game or review [step] of [stage] (a missed question comes back until every one is
// right), or with no [step] the stage's skip test (the first miss ends it). A wrong answer costs
// one energy. Records the finish itself, then emits exit. Mirrors mobile `JourneyGameScreen`.
type Phase = 'loading' | 'unsupported' | 'unverified' | 'noEnergy' | 'playing' | 'finished';

const props = defineProps<{ stage: JourneyStage; step: JourneyStep | null }>();
const emit = defineEmits<{ exit: [] }>();
const { t } = useI18n();
const journey = useJourneyStore();
const lives = journey.lives;
const dialog = useDialog();
const message = useMessage();

const isSkipTest = props.step === null;
const questions = props.step ? playableQuestions(props.step) : skipTestQuestions(props.stage);
const newQueue = () => reactive(new JourneyGameQueue(questions, !isSkipTest)) as JourneyGameQueue;

const queue = shallowRef(newQueue());
/** Bumped per shown question so each question view starts fresh. */
const turn = ref(0);
// Nothing this app version can play: never a free finish.
const phase = ref<Phase>(questions.length ? 'loading' : 'unsupported');
/** An answer or the finish is in progress: clicks wait. */
const busy = ref(false);
const quitOpen = ref(false);
const finish = shallowRef<JourneyFinish | null>(null);
let alive = true;
let leaving = false;

const question = computed(() => queue.value.current);
const answered = computed(() => queue.value.isAnswered);
const label = computed(() => {
    if (!props.step) return t('journeySkipTest');
    const kind = props.step.kind === 'review' ? t('journeyKindReview') : t('journeyKindGame');
    return props.step.title ? `${kind} · ${props.step.title}` : kind;
});
const note = computed(() => {
    if (queue.value.lastRight !== false) return null;
    return isSkipTest ? t('journeySkipTestFailed') : t('journeyComesBack');
});

onMounted(async () => {
    if (phase.value === 'unsupported') return;
    await lives.refresh();
    if (!alive) return;
    // Web can't verify energy offline: play waits rather than ignoring the lives.
    if (!lives.known) phase.value = 'unverified';
    else phase.value = lives.lives > 0 ? 'playing' : 'noEnergy';
});
onBeforeUnmount(() => {
    alive = false;
});

// Energy came back while the no-energy panel shows: play (a fresh start of the step).
watch(() => lives.lives, (count) => {
    if (phase.value === 'noEnergy' && count > 0) phase.value = 'playing';
});

async function recheck() {
    await lives.refresh();
    if (alive && phase.value === 'noEnergy' && lives.lives > 0) phase.value = 'playing';
}

function leave() {
    if (leaving) return;
    leaving = true;
    emit('exit');
}

function askQuit() {
    if (leaving || quitOpen.value) return;
    if (phase.value !== 'playing') {
        leave();
        return;
    }
    quitOpen.value = true;
    dialog.warning({
        title: t('journeyQuitTitle'),
        content: t('journeyQuitBody'),
        positiveText: t('journeyQuit'),
        negativeText: t('journeyStay'),
        onPositiveClick: () => leave(),
        onAfterLeave: () => {
            quitOpen.value = false;
        },
    });
}

async function onAnswer(right: boolean) {
    const current = queue.value;
    if (phase.value !== 'playing' || busy.value || current.isAnswered || current.isDone) return;
    busy.value = true;
    current.answer(right);
    playSound(right ? correctSoundUrl : wrongSoundUrl);
    if (!right) {
        try {
            await lives.loseLife();
        } catch {
            // The energy couldn't be saved; the game goes on.
        }
    }
    if (!alive) return;
    busy.value = false;
}

function onContinue() {
    const current = queue.value;
    if (phase.value !== 'playing' || busy.value || !current.isAnswered) return;
    if (current.failed) {
        // The skip test ended on a miss: nothing is recorded.
        leave();
        return;
    }
    if (current.lastRight === false && lives.lives <= 0) {
        // The last energy is gone: the step's progress is lost and it starts over once energy is back.
        queue.value = newQueue();
        turn.value++;
        phase.value = 'noEnergy';
        return;
    }
    current.advance();
    turn.value++;
    if (current.isDone) finishGame();
}

function finishGame() {
    busy.value = true;
    const current = queue.value;
    const result = props.step
        ? journey.finishStep(props.stage, props.step, { correct: current.firstTryCorrect, total: current.total })
        : journey.passSkipTest(props.stage);
    if (!result) {
        // Played but not saved (e.g. storage full): say so rather than leaving silently.
        message.error(t('journeySaveFailed'));
        leave();
        return;
    }
    if (isSkipTest) message.success(t('journeySkipTestPassed'));
    finish.value = result;
    phase.value = 'finished';
}

useGameKeys((event) => {
    if (event.key !== 'Enter' || phase.value !== 'playing' || busy.value || !answered.value) return false;
    onContinue();
    return true;
});
</script>

<template>
    <div class="journey-game">
        <header class="journey-game-head">
            <JourneyGameBar
                :current="queue.answeredRight"
                :total="queue.total"
                :lives="lives.lives"
                :label="phase === 'playing' ? label : undefined"
                @quit="askQuit"
            />
        </header>

        <main class="journey-game-main">
            <div v-if="phase === 'loading'" class="journey-game-center"><NSpin size="medium" /></div>

            <div v-else-if="phase === 'unsupported' || phase === 'unverified'" class="journey-game-panel">
                <p>{{ phase === 'unsupported' ? t('journeyStepUnsupported') : t('journeyEnergyUnverified') }}</p>
                <NButton type="primary" size="large" :focusable="false" @click="leave">{{ t('journeyBack') }}</NButton>
            </div>

            <JourneyNoEnergy
                v-else-if="phase === 'noEnergy'"
                :next-recovery-at="lives.nextRecoveryAt"
                @back="leave"
                @recheck="recheck"
            />

            <template v-else-if="phase === 'playing' && question">
                <JourneyQa
                    v-if="question.type === 'qa'"
                    :key="`qa-${turn}`"
                    :question="question"
                    :answered="answered"
                    :locked="busy || quitOpen"
                    @answer="onAnswer"
                />
                <JourneyTf
                    v-else-if="question.type === 'tf'"
                    :key="`tf-${turn}`"
                    :question="question"
                    :answered="answered"
                    :locked="busy || quitOpen"
                    @answer="onAnswer"
                />
                <JourneyFp
                    v-else
                    :key="`fp-${turn}`"
                    :question="question"
                    :answered="answered"
                    :locked="busy || quitOpen"
                    @answer="onAnswer"
                />
            </template>
        </main>

        <footer v-if="phase === 'playing' && question && answered" class="journey-game-foot">
            <JourneyFeedback
                :question="question"
                :right="queue.lastRight === true"
                :note="note"
                :busy="busy"
                @continue="onContinue"
            />
        </footer>

        <JourneyFinishDialog
            v-if="phase === 'finished' && finish"
            :finish="finish"
            :stage="stage"
            :correct="step ? queue.firstTryCorrect : null"
            :total="step ? queue.total : null"
            @close="leave"
        />
    </div>
</template>

<style scoped>
.journey-game {
    height: 100%; display: flex; flex-direction: column; overflow: hidden;
    width: 100%; max-width: 680px; margin: 0 auto;
}
.journey-game-head { flex: none; padding: 12px 16px 8px; }
.journey-game-main { flex: 1 1 0; min-height: 0; overflow-y: auto; padding: 8px 16px 24px; }
.journey-game-foot { flex: none; padding: 0 16px 16px; }
.journey-game-center { height: 100%; min-height: 200px; display: grid; place-items: center; }
.journey-game-panel {
    max-width: 380px; margin: 24px auto 0; padding: 28px 24px; border-radius: 24px; text-align: center;
    border: 1px solid var(--theme-border); background: var(--theme-bg-elevated); color: var(--theme-text);
    display: flex; flex-direction: column; align-items: center; gap: 16px;
}
.journey-game-panel p { margin: 0; }
</style>
