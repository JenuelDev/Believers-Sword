<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { NSpin, NSwitch } from 'naive-ui';
import { ArrowClockwise24Regular, ChevronRight24Regular, Person24Regular } from '@vicons/fluent';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from '../../store/authStore';
import { useStreakProgressStore } from '../../store/streakProgressStore';
import { resolveAvatarUrl, useAvatarUrl } from '../../util/avatar';
import { fetchBoard, fetchMe, setHidden, type HallOfFameBoard, type HallOfFameEntry, type HallOfFameMe } from './hallOfFameApi';
import { maskedName, medalFor, youState } from './hallOfFame';

// The Hall of Fame tab of Achievements: the longest current App Open streaks and, pinned below,
// your own rank with "Hide my name". Pending streak days are sent first, so today's open counts.
const { t, locale } = useI18n();
const auth = useAuthStore();
const progress = useStreakProgressStore();
const router = useRouter();
const myPhoto = useAvatarUrl(100);

const board = ref<HallOfFameBoard | null>(null);
const me = ref<HallOfFameMe | null>(null);
const failed = ref(false);
const loading = ref(false);
const hidden = ref<boolean | null>(null);
const saving = ref(false);
const hideFailed = ref(false);
const you = computed(() => youState(!!auth.token, me.value));
const number = computed(() => new Intl.NumberFormat(locale.value));
const broken = reactive(new Set<string>());

function photo(entry: HallOfFameEntry): string | null {
    const url = entry.hidden ? null : resolveAvatarUrl(entry.profile_picture, 100);
    return url && !broken.has(url) ? url : null;
}

let loadId = 0;
/** Sends pending streak days, then loads the board and (signed in) your rank. The newest load wins; a failed one keeps what is shown. */
async function load() {
    const id = ++loadId;
    const token = auth.token;
    loading.value = true;
    try {
        await progress.sync();
    } catch {
        // The board still loads; today's open shows once it syncs.
    }
    try {
        const [nextBoard, nextMe] = await Promise.all([fetchBoard(), token ? fetchMe(token) : Promise.resolve(null)]);
        if (id !== loadId) return;
        board.value = nextBoard;
        me.value = nextMe;
        if (!saving.value) hidden.value = nextMe?.hidden ?? null;
        failed.value = false;
    } catch {
        if (id === loadId) failed.value = true;
    } finally {
        if (id === loadId) loading.value = false;
    }
}

async function toggleHidden(value: boolean) {
    const token = auth.token;
    if (saving.value || !token) return;
    const previous = hidden.value ?? me.value?.hidden ?? false;
    saving.value = true;
    hidden.value = value;
    hideFailed.value = false;
    try {
        await setHidden(token, value);
        // The board reads names fresh: show this change in your own row too.
        if (token === auth.token) void load();
    } catch {
        if (token !== auth.token) return;
        hidden.value = previous;
        hideFailed.value = true;
        // The save may have reached the server even though its reply did not.
        void load();
    } finally {
        saving.value = false;
    }
}

watch(() => auth.token, () => {
    me.value = null;
    hidden.value = null;
    hideFailed.value = false;
    void load();
}, { immediate: true });
</script>

<template>
    <section class="fame" :aria-busy="loading">
        <header class="fame-heading">
            <div>
                <h2 class="achievement-section-heading">{{ t('hallOfFameHeading') }}</h2>
                <p class="fame-note">{{ t('hallOfFameOnTimeNote') }}</p>
            </div>
            <button v-if="board !== null" class="achievement-back" type="button" :aria-label="t('hallOfFameRefresh')"
                :disabled="loading" @click="load">
                <ArrowClockwise24Regular aria-hidden="true" />
            </button>
        </header>
        <template v-if="board === null">
            <div v-if="failed" class="achievement-empty-state">
                <p>{{ t('achievementLoadError') }}</p>
                <button class="achievement-solid-button" type="button" @click="load">{{ t('achievementRetry') }}</button>
            </div>
            <div v-else class="achievement-empty-state"><NSpin /></div>
        </template>
        <template v-else>
            <p v-if="failed" class="fame-error" role="status">{{ t('achievementLoadError') }}</p>
            <p v-if="!board.entries.length" class="achievement-empty-state">{{ t('hallOfFameEmpty') }}</p>
            <ol v-else class="fame-list">
                <li v-for="(entry, index) in board.entries" :key="index" class="fame-row">
                    <span class="fame-rank" :data-medal="medalFor(entry.rank) ?? undefined">{{ number.format(entry.rank) }}</span>
                    <span class="fame-avatar">
                        <img v-if="photo(entry)" :src="photo(entry)!" alt="" @error="broken.add(photo(entry)!)">
                        <Person24Regular v-else aria-hidden="true" />
                    </span>
                    <span class="fame-name">
                        <strong>{{ entry.hidden || !entry.name ? t('hallOfFameAnonymous') : maskedName(entry.name) }}</strong>
                        <small>{{ t('hallOfFameBest', { count: number.format(entry.best) }) }}</small>
                    </span>
                    <strong class="fame-days">{{ t('achievementDays', { count: number.format(entry.current) }, entry.current) }}</strong>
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
                <p v-if="me.rank === null" class="fame-name">{{ t('hallOfFameNotRanked') }}</p>
                <span v-else class="fame-name">
                    <strong>{{ t('hallOfFameYou') }}</strong>
                    <small>{{ t('hallOfFameYourRank', { rank: number.format(me.rank), total: number.format(me.total_ranked) }) }}</small>
                </span>
                <strong v-if="me.rank !== null" class="fame-days">{{ t('achievementDays', { count: number.format(me.current) }, me.current) }}</strong>
            </div>
            <div class="fame-hide">
                <span>{{ t('hallOfFameHideName') }}</span>
                <NSwitch :value="hidden ?? me.hidden" :disabled="saving" :aria-label="t('hallOfFameHideName')" @update:value="toggleHidden" />
            </div>
            <p v-if="hideFailed" class="fame-error" role="alert">{{ t('hallOfFameHideFailed') }}</p>
        </div>
    </section>
</template>
