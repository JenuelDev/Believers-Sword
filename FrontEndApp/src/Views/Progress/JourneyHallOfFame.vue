<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { NSpin } from 'naive-ui';
import { ArrowClockwise24Regular, ChevronRight24Regular, Diamond24Filled, Person24Regular } from '@vicons/fluent';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '../../store/authStore';
import { useJourneyStore } from '../../store/journeyStore';
import { resolveAvatarUrl, useAvatarUrl } from '../../util/avatar';
import {
    fetchFameBoard, fetchFameMe,
    type JourneyFameBoard, type JourneyFameEntry, type JourneyFameMe, type JourneyFamePeriod,
} from '../Journey/journeyApi';
import { maskedName, medalFor, youState } from './hallOfFame';

// The Journey board of the Hall of Fame: stages finished and diamonds, this week or all time,
// with your own rank pinned below. Pending Journey progress is sent first, but never for long.
const { t, locale } = useI18n();
const auth = useAuthStore();
const journey = useJourneyStore();
const router = useRouter();
const myPhoto = useAvatarUrl(100);

const SYNC_WAIT_MS = 4000;
const periods: JourneyFamePeriod[] = ['week', 'all'];
const period = ref<JourneyFamePeriod>('week');
const board = ref<JourneyFameBoard | null>(null);
const me = ref<JourneyFameMe | null>(null);
const failed = ref(false);
const loading = ref(false);
const you = computed(() => youState(!!auth.token, me.value));
const number = computed(() => new Intl.NumberFormat(locale.value));
const broken = reactive(new Set<string>());

function photo(entry: JourneyFameEntry): string | null {
    const url = entry.hidden ? null : resolveAvatarUrl(entry.profile_picture, 100);
    return url && !broken.has(url) ? url : null;
}

/** Sends pending progress so a stage just finished counts; an offline outbox waits at most 4 seconds. */
async function syncFirst() {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        journey.start();
        await Promise.race([
            journey.sync(),
            new Promise<void>((resolve) => { timer = setTimeout(resolve, SYNC_WAIT_MS); }),
        ]);
    } catch {
        // The board still loads; the progress shows once it syncs.
    } finally {
        clearTimeout(timer);
    }
}

let loadId = 0;
/** Loads the board and (signed in) your rank for the chosen period. The newest load wins; a failed one keeps what is shown. */
async function load() {
    const id = ++loadId;
    const token = auth.token;
    const chosen = period.value;
    loading.value = true;
    await syncFirst();
    try {
        const [nextBoard, nextMe] = await Promise.all([
            fetchFameBoard(chosen),
            token ? fetchFameMe(token, chosen) : Promise.resolve(null),
        ]);
        if (id !== loadId) return;
        board.value = nextBoard;
        me.value = nextMe;
        failed.value = false;
    } catch {
        if (id === loadId) failed.value = true;
    } finally {
        if (id === loadId) loading.value = false;
    }
}

watch([period, () => auth.token], () => {
    board.value = null;
    me.value = null;
    failed.value = false;
    void load();
}, { immediate: true });
</script>

<template>
    <section class="fame" :aria-busy="loading">
        <header class="fame-heading">
            <div class="achievement-filters journey-fame-periods">
                <button v-for="option in periods" :key="option" type="button" :aria-pressed="period === option"
                    @click="period = option">{{ t(option === 'week' ? 'journeyFameWeek' : 'journeyFameAll') }}</button>
            </div>
            <button v-if="board !== null" class="achievement-back" type="button" :aria-label="t('hallOfFameRefresh')"
                :disabled="loading" @click="load">
                <ArrowClockwise24Regular aria-hidden="true" />
            </button>
        </header>
        <template v-if="board === null">
            <div v-if="failed" class="achievement-empty-state">
                <p>{{ t('journeyFameError') }}</p>
                <button class="achievement-solid-button" type="button" @click="load">{{ t('journeyRetry') }}</button>
            </div>
            <div v-else class="achievement-empty-state"><NSpin /></div>
        </template>
        <template v-else>
            <p v-if="failed" class="fame-error" role="status">{{ t('journeyFameError') }}</p>
            <p v-if="!board.entries.length" class="achievement-empty-state">{{ t('journeyFameEmpty') }}</p>
            <ol v-else class="fame-list">
                <li v-for="(entry, index) in board.entries" :key="index" class="fame-row">
                    <span class="fame-rank" :data-medal="medalFor(entry.rank) ?? undefined">{{ number.format(entry.rank) }}</span>
                    <span class="fame-avatar">
                        <img v-if="photo(entry)" :src="photo(entry)!" alt="" @error="broken.add(photo(entry)!)">
                        <Person24Regular v-else aria-hidden="true" />
                    </span>
                    <span class="fame-name">
                        <strong>{{ entry.hidden || !entry.name ? t('hallOfFameAnonymous') : maskedName(entry.name) }}</strong>
                        <small>{{ t('journeyFameStages', { count: number.format(entry.stages) }, entry.stages) }}</small>
                    </span>
                    <strong class="fame-days journey-fame-diamonds" :title="t('journeyDiamondsLabel')">
                        <Diamond24Filled aria-hidden="true" />
                        <span class="journey-fame-sr">{{ t('journeyDiamondsLabel') }}</span>
                        {{ number.format(entry.diamonds) }}
                    </strong>
                </li>
            </ol>
        </template>
        <button v-if="you === 'guest'" class="fame-you" type="button" @click="router.push({ name: 'Login' })">
            <Person24Regular aria-hidden="true" />
            <strong>{{ t('hallOfFameSignIn') }}</strong>
            <ChevronRight24Regular aria-hidden="true" />
        </button>
        <div v-else-if="me" class="fame-you">
            <div class="fame-you-row">
                <span class="fame-avatar">
                    <img v-if="myPhoto && !broken.has(myPhoto)" :src="myPhoto" alt="" @error="broken.add(myPhoto!)">
                    <Person24Regular v-else aria-hidden="true" />
                </span>
                <p v-if="me.rank === null" class="fame-name">{{ t('journeyFameNotRanked') }}</p>
                <span v-else class="fame-name">
                    <strong>{{ t('journeyFameYourRank', { rank: number.format(me.rank) }) }}</strong>
                    <small>{{ t('journeyFameStages', { count: number.format(me.stages) }, me.stages) }}</small>
                </span>
                <strong v-if="me.rank !== null" class="fame-days journey-fame-diamonds" :title="t('journeyDiamondsLabel')">
                    <Diamond24Filled aria-hidden="true" />
                    <span class="journey-fame-sr">{{ t('journeyDiamondsLabel') }}</span>
                    {{ number.format(me.diamonds) }}
                </strong>
            </div>
        </div>
    </section>
</template>

<style scoped>
.journey-fame-periods { margin: 0; }
.journey-fame-diamonds { display: inline-flex; align-items: center; gap: .3rem; }
.journey-fame-diamonds svg { width: 1.1rem; height: 1.1rem; color: #f2b705; }
.journey-fame-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
