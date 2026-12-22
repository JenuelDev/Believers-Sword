import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import { useAuthStore } from './authStore';
import { createJourneyContent } from './journey/journeyContent';
import { createJourneyLives } from './journey/journeyLives';
import { skipTestQuestions, type JourneyStage, type JourneyStep, type JourneyStreak } from '../Views/Journey/core/models';
import { canPlayStep, currentStage as firstUnfinished, journeyDay, stepState, streakOf, type JourneyStepState } from '../Views/Journey/core/rules';
import {
    addDay, adopt, applySummary, diamondsOf, doneOf, parseRecord, settle, toApi,
    type JourneyOutboxItem, type JourneyRecord,
} from '../Views/Journey/core/progress';
import { fetchProgress, sendBatch } from '../Views/Journey/journeyApi';

/** What finishing a step or a skip test did. */
export interface JourneyFinish { diamonds: number; stageFinished: boolean; newlyDone: boolean }

const prefix = 'journey_v1_';
/** Download the next pack when the current stage is this close to the end of what's here. */
const prefetchStages = 3;

/**
 * The Bible Journey on desktop and web (mirrors mobile `JourneyProvider`): the downloaded stages,
 * the owner's progress kept locally first (`guest` / `user_<id>`) and sent in order when online,
 * and the streak, diamonds and lives in the top bar. Guest progress moves to the first account that
 * signs in. See the mobile repo's `docs/bible-journey.md`.
 */
export const useJourneyStore = defineStore('journey', () => {
    const auth = useAuthStore();
    const content = createJourneyContent();
    const lives = createJourneyLives();
    const started = ref(false);
    const loaded = ref(false);
    const offline = ref(false);
    const revision = ref(0);

    const owner = computed(() => {
        if (!started.value) return null;
        if (!auth.token) return 'guest';
        return auth.user?.id == null ? null : `user_${auth.user.id}`;
    });
    const read = (account: string) => parseRecord(localStorage.getItem(prefix + account));
    const record = computed<JourneyRecord>(() => {
        void revision.value;
        return read(owner.value ?? '');
    });
    function save(account: string, value: JourneyRecord) {
        localStorage.setItem(prefix + account, JSON.stringify(value));
        if (account === owner.value) revision.value++;
    }

    const stages = content.stages;
    const done = computed(() => doneOf(record.value, stages.value));
    const current = computed(() => firstUnfinished(stages.value, done.value.stages));
    /** Loaded, and whose progress is known: a session whose account hasn't loaded shows nothing yet. */
    const isLoaded = computed(() => loaded.value && owner.value !== null);
    const isGuest = computed(() => owner.value === 'guest');
    const diamonds = computed(() => diamondsOf(record.value));
    const pendingCount = computed(() => record.value.outbox.length);
    const today = ref(journeyDay(new Date()));
    /** The longer of the local and the server streak: either may lag. */
    const streak = computed<JourneyStreak>(() => {
        const local = streakOf(record.value.days, today.value);
        const server = record.value.server_streak;
        return server.current > local.current ? server : local;
    });

    const stateOf = (stage: JourneyStage, step: JourneyStep): JourneyStepState => stepState(stage, step, current.value, done.value);
    const canPlay = (stage: JourneyStage, step: JourneyStep) => canPlayStep(stage, step, current.value, done.value);
    /** The skip test is offered on the current stage only. */
    const canSkip = (stage: JourneyStage) => current.value?.id === stage.id && skipTestQuestions(stage).length > 0;
    const isStepDone = (id: number) => done.value.steps.has(id);
    const isStageDone = (id: number) => done.value.stages.has(id);

    /** Reads the cached stages, then refreshes them and the progress. Idempotent. */
    function start() {
        if (started.value) return;
        started.value = true;
        content.load();
        loaded.value = true;
        void lives.refresh();
        void refresh();
        window.addEventListener('online', refresh);
        window.addEventListener('focus', onFocus);
        window.addEventListener('storage', (event) => {
            if (event.key === prefix + owner.value) revision.value++;
        });
    }

    function onFocus() {
        today.value = journeyDay(new Date());
        void lives.refresh();
        void sync();
    }

    /** Downloads newer stages and syncs progress. Failures keep what's here. */
    /** The first download after opening, while nothing is cached yet. */
    const refreshing = ref(false);

    async function refresh() {
        refreshing.value = true;
        try {
            await content.refreshIfPublished();
            await ensureAhead();
            offline.value = false;
        } catch {
            offline.value = true;
        } finally {
            refreshing.value = false;
        }
        await sync();
    }

    /** "Download more stages": the next pack now, wherever the player is. */
    async function loadMore() {
        try {
            await content.extend();
            offline.value = false;
        } catch {
            offline.value = true;
        }
    }

    async function ensureAhead() {
        const index = current.value ? stages.value.indexOf(current.value) : stages.value.length;
        if (content.nextAfter.value === null || index < stages.value.length - prefetchStages) return;
        await content.extend();
    }

    function write(item: Omit<JourneyOutboxItem, 'request_id' | 'day'>): boolean {
        const account = owner.value;
        if (!account) return false;
        const day = journeyDay(new Date());
        today.value = day;
        const next = read(account);
        next.outbox.push({ ...item, request_id: crypto.randomUUID(), day });
        addDay(next, day);
        try {
            save(account, next);
        } catch {
            return false;
        }
        void ensureAhead().catch(() => { offline.value = true; }).finally(() => void sync());
        return true;
    }

    /** Records a finished step (any score). The first finish earns its diamonds; a replay counts the day only. */
    function finishStep(stage: JourneyStage, step: JourneyStep, score?: { correct: number; total: number }): JourneyFinish | null {
        if (!owner.value || !canPlay(stage, step)) return null;
        const newly = !isStepDone(step.id);
        const wasFinished = isStageDone(stage.id);
        const credit = newly ? step.diamonds : 0;
        if (!write({ type: 'step', id: step.id, credit, ...(score ?? {}) })) return null;
        return { diamonds: credit, stageFinished: !wasFinished && isStageDone(stage.id), newlyDone: newly };
    }

    /** Records a passed skip test of the current stage: every step not done yet earns its diamonds. */
    function passSkipTest(stage: JourneyStage): JourneyFinish | null {
        if (!owner.value || !canSkip(stage)) return null;
        const credit = stage.steps.filter((s) => !isStepDone(s.id)).reduce((sum, s) => sum + s.diamonds, 0);
        if (!write({ type: 'skip_test', id: stage.id, credit })) return null;
        return { diamonds: credit, stageFinished: true, newlyDone: true };
    }

    let generation = 0;
    let syncing: Promise<void> | null = null;
    let again = false;

    /** Sends the outbox in order, then takes the server's state. A call during a sync folds into it. */
    function sync(): Promise<void> {
        if (syncing) {
            again = true;
            return syncing;
        }
        syncing = (async () => {
            try {
                do {
                    again = false;
                    await syncOnce(generation);
                } while (again);
            } finally {
                syncing = null;
            }
        })();
        return syncing;
    }

    async function syncOnce(session: number) {
        const account = owner.value;
        const token = auth.token;
        if (!account || account === 'guest' || !token) return;
        try {
            for (;;) {
                const batch = read(account).outbox.slice(0, 100);
                if (!batch.length) break;
                const results = await sendBatch(token, batch.map(toApi));
                if (session !== generation) return;
                // 200: applied. 4xx: refused for good (the server's order or content differs); dropped,
                // and the pull below restores the truth.
                const settled = new Map(results.filter((r) => Number.isInteger(r?.status) && r.status < 500)
                    .map((r) => [String(r.request_id), r]));
                const next = read(account);
                // Another window may have settled some of these meanwhile: count only those still queued.
                const queued = new Set(next.outbox.map((item) => item.request_id));
                for (const item of batch) {
                    const result = settled.get(item.request_id);
                    if (result?.status !== 200 || !queued.has(item.request_id)) continue;
                    const stage = item.type === 'skip_test' ? stages.value.find((s) => s.id === item.id) : null;
                    settle(next, item, stage ? stage.steps.map((s) => s.id) : [], result.result?.diamonds_earned);
                }
                next.outbox = next.outbox.filter((item) => !settled.has(item.request_id));
                save(account, next);
                if (settled.size < batch.length) break;
            }
            const summary = await fetchProgress(token, journeyDay(new Date()));
            if (session !== generation) return;
            const next = read(account);
            applySummary(next, summary);
            save(account, next);
            offline.value = false;
        } catch {
            if (session === generation) offline.value = true;
        }
    }

    /** Signed-out progress joins the first account that signs in; the guest record is then cleared. */
    function adoptGuest(account: string) {
        const guest = read('guest');
        if (!guest.outbox.length && !guest.days.length) return;
        const next = read(account);
        adopt(next, guest);
        save(account, next);
        localStorage.removeItem(prefix + 'guest');
    }

    watch([owner, () => auth.token], ([account], [previous]) => {
        generation++;
        if (account && account !== 'guest' && account !== previous) adoptGuest(account);
        revision.value++;
        void sync();
    });

    return {
        stages, current, isLoaded, isGuest, offline, diamonds, streak, pendingCount, lives,
        hasMoreStages: computed(() => content.nextAfter.value !== null), downloaded: content.downloaded,
        published: content.published, refreshing, image: content.image, start, refresh, loadMore, sync, finishStep, passSkipTest,
        stateOf, canPlay, canSkip, isStepDone, isStageDone,
    };
});
