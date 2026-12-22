<script lang="ts" setup>
import { ref, onMounted, onBeforeUnmount, computed, watch } from 'vue';
import { NSpin, NModal, NSteps, NStep, useDialog } from 'naive-ui';
import { Icon } from '@iconify/vue';
import { useI18n } from 'vue-i18n';
import { useBibleStore } from '../../store/BibleStore';
import { useDevotionStreakStore } from '../../store/devotionStreakStore';
import { bibleBooks } from '../../util/books';
import { getBibleService } from '../../services/BibleService';
import { useDevotionCompletion } from './useDevotionCompletion';
import { useAuthStore } from '../../store/authStore';
import { useMenuStore } from '../../store/menu';
import { useDevotionalPlanStore } from '../../store/devotionalPlanStore';
import DailyDevotionalAd from './DailyDevotionalAd.vue';
import CalibrationDialog from './calibration/CalibrationDialog.vue';
import CalibrationIntro from './calibration/CalibrationIntro.vue';
import { isNewDay, localDate } from './calibration/plan';

// Maps i18n locale names to ISO codes used in devotionals.db.
// Falls back to 'en' for any locale not in the DB.
const localeToLangCode: Record<string, string> = {
    English: 'en',
    Korean: 'ko',
    Portuguese: 'pt',
    Filipino: 'tl',
};

interface Devotional {
    id: number;
    title: string;
    day_number: number;
    pause: string;
    listen: string;
    think: string;
    pray: string;
    go_action: string;
    verses: string[];
}

const steps = [
    { key: 'pause', label: 'Pause', icon: 'mdi:pause-circle-outline' },
    { key: 'listen', label: 'Listen', icon: 'mdi:ear-hearing' },
    { key: 'think', label: 'Think', icon: 'mdi:head-lightbulb-outline' },
    { key: 'pray', label: 'Pray', icon: 'mdi:hands-pray' },
    { key: 'go', label: 'Go', icon: 'mdi:arrow-right-circle-outline' },
] as const;

const { locale, t } = useI18n();
const dialog = useDialog();
const devotional = ref<Devotional | null>(null);
const loading = ref(true);
const activeStep = ref(0);
const bibleStore = useBibleStore();
const devotionStreak = useDevotionStreakStore();
const auth = useAuthStore();
const menu = useMenuStore();
const planStore = useDevotionalPlanStore();
const showCalibration = ref(false);
// Reader navigation hides routed pages without unmounting them.
const showAds = computed(() => !window.isElectron && !auth.isSyncEntitled
    && menu.isRouter && menu.menuSelected === '/daily-devotional');

// The synced day remains authoritative even when it arrives after mount.
const { finished, saving, saveError, finishDevotion, readAgain } = useDevotionCompletion(
    () => devotionStreak.completedToday,
    () => devotionStreak.recordTodayCompleted(),
);

// "Start Devotion again" — confirm, then re-open the steps from the beginning.
function restartDevotion() {
    dialog.warning({
        title: t('Start Devotion again'),
        content: t("Do you want to go through today's devotion again?"),
        positiveText: t('Yes'),
        negativeText: t('No'),
        onPositiveClick: () => {
            readAgain();
            activeStep.value = 0;
        },
    });
}

const weekLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function langCode(): string {
    return localeToLangCode[locale.value] ?? 'en';
}

function hasVisibleText(html: string): boolean {
    return html.replace(/<[^>]*>/g, '').trim().length > 0;
}

// Verse preview modal
const showVerseModal = ref(false);
const verseModalTitle = ref('');
const verseModalLoading = ref(false);
const verseModalTexts = ref<Array<{ version: string; text: string }>>([]);

const today = new Date();
const dateLabel = today.toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
});

// When today's devotion is done, the next one unlocks tomorrow.
const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
const tomorrowLabel = tomorrow.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
});

const stepContent = computed(() => {
    if (!devotional.value) return '';
    const d = devotional.value;
    const keys: Record<string, string> = {
        pause: d.pause,
        listen: d.listen,
        think: d.think,
        pray: d.pray,
        go: d.go_action,
    };
    return keys[steps[activeStep.value].key] || '';
});

function nextStep() {
    if (activeStep.value < steps.length - 1) {
        activeStep.value++;
    }
}

function prevStep() {
    if (activeStep.value > 0) {
        activeStep.value--;
    }
}

async function openVersePreview(verseRef: string) {
    const parts = verseRef.split(':');
    if (parts.length < 2) return;
    const bookName = parts[0].replace(/_/g, ' ');
    const chapter = parseInt(parts[1]);
    const verseNum = parts[2] ? parseInt(parts[2]) : null;

    const book = bibleBooks.find(
        (b) =>
            b.title.toLowerCase() === bookName.toLowerCase() ||
            b.short_name.toLowerCase() === bookName.toLowerCase()
    );
    if (!book) return;

    verseModalTitle.value = verseRef.replace(/:/g, ' ');
    verseModalTexts.value = [];
    verseModalLoading.value = true;
    showVerseModal.value = true;

    try {
        const bibleService = getBibleService();
        const rows = await bibleService.getVerses({
            bible_versions: bibleStore.selectedBibleVersions,
            book_number: book.book_number,
            selected_chapter: chapter,
        });

        if (verseNum && rows.length) {
            const row = rows.find((r: any) => r.verse === verseNum);
            if (row) {
                verseModalTexts.value = (row.version || [])
                    .filter((v: any) => v.text && hasVisibleText(v.text))
                    .map((v: any) => ({
                        version: v.version.replace('.SQLite3', ''),
                        text: v.text,
                    }));
            }
        } else if (rows.length) {
            verseModalTexts.value = rows.flatMap((r: any) =>
                (r.version || [])
                    .filter((v: any) => v.text && hasVisibleText(v.text))
                    .map((v: any) => ({
                        version: `${v.version.replace('.SQLite3', '')} — v${r.verse}`,
                        text: v.text,
                    }))
            );
        }
    } finally {
        verseModalLoading.value = false;
    }
}

// The local date today's reading was loaded for; a new day loads the next one.
const shownDate = ref(localDate(new Date()));

// In personal mode today's reading comes from the calibrated year; otherwise the bundled (or web) reading as always.
async function loadTodayDevotional() {
    shownDate.value = localDate(new Date());
    if (planStore.isPersonal) {
        devotional.value = planStore.todayReading();
        loading.value = false;
        return;
    }
    loading.value = true;
    try {
        devotional.value = await window.browserWindow.getTodayDevotional(langCode());
    } finally {
        loading.value = false;
    }
}

// "Day n of 365" in a personal year, else the bundled day of the year.
const dayBadge = computed(() => {
    void shownDate.value;
    const day = planStore.todayNumber();
    const total = planStore.plan?.readings.length;
    if (planStore.isPersonal && day && total) return t('devotionalTodayOf', { day, total });
    return `${t('Day')} ${devotional.value?.day_number ?? ''}`;
});

onMounted(async () => {
    await planStore.start();
    // The web keeps no copy of the year: wait for the account's, so the standard reading never shows first.
    if (!window.isElectron) await planStore.refresh();
    void loadTodayDevotional();
    // A recalibration on another device shows up: hourly on the desktop app, on every open on the web.
    if (window.isElectron) void planStore.refresh();
    // If today's devotion is already done, open straight to the completion view.
    void devotionStreak.loadDays();
    window.addEventListener('focus', refreshWebDays);
    window.addEventListener('online', refreshWebDays);
    window.addEventListener('focus', turnToToday);
    document.addEventListener('visibilitychange', turnToToday);
});

// A page left open overnight turns to the new day's reading when the reader comes back to it.
function turnToToday() {
    if (document.visibilityState === 'hidden' || !isNewDay(shownDate.value, new Date())) return;
    activeStep.value = 0;
    void loadTodayDevotional();
    void devotionStreak.loadDays();
}

// Web storage is REST-backed, including for accounts without automatic sync.
function refreshWebDays() {
    if (!window.isElectron) void devotionStreak.loadDays();
}

onBeforeUnmount(() => {
    window.removeEventListener('focus', refreshWebDays);
    window.removeEventListener('online', refreshWebDays);
    window.removeEventListener('focus', turnToToday);
    document.removeEventListener('visibilitychange', turnToToday);
});

watch(locale, loadTodayDevotional);
watch(() => planStore.plan, () => {
    activeStep.value = 0;
    void loadTodayDevotional();
});
</script>

<template>
    <div class="daily-devotional">
        <div class="devo-container">
            <!-- Loading -->
            <div v-if="loading" class="flex justify-center py-20">
                <NSpin size="medium" />
            </div>

            <!-- No content -->
            <div v-else-if="!devotional" class="text-center opacity-50 py-20">
                <Icon icon="mdi:book-off-outline" class="text-5xl mb-3" />
                <p>No devotional found for today.</p>
            </div>

            <template v-else>
                <!-- In-progress devotion — hidden once finished -->
                <template v-if="!finished">
                <CalibrationIntro @calibrate="showCalibration = true" />
                <!-- Header -->
                <div class="devo-header">
                    <p class="devo-date">{{ dateLabel }}</p>
                    <div class="devo-badge-row">
                        <span class="devo-day-badge">{{ dayBadge }}</span>
                        <button type="button" class="devo-calibrate-btn" :title="t('devotionalCalibrate')"
                            :aria-label="t('devotionalCalibrate')" @click="showCalibration = true">
                            <Icon icon="mdi:tune-variant" />
                        </button>
                    </div>
                    <h1 class="devo-title">{{ devotional.title }}</h1>

                    <!-- Verse chips -->
                    <div v-if="devotional.verses?.length" class="devo-verses">
                        <button
                            v-for="verse in devotional.verses"
                            :key="verse"
                            class="verse-chip"
                            :title="`${verse.replace(/:/g, ' ')}`"
                            @click="openVersePreview(verse)"
                        >
                            <Icon icon="mdi:book-open-variant" class="text-xs" />
                            {{ verse.replace(/:/g, ' ') }}
                        </button>
                    </div>
                </div>

                <!-- Step progress bar -->
                <NSteps :current="activeStep + 1" class="devo-steps" size="small">
                    <NStep
                        v-for="(step, i) in steps"
                        :key="step.key"
                        :title="t(step.label)"
                        class="devo-step"
                        :class="{ 'devo-step-active': i === activeStep }"
                        @click="activeStep = i"
                        style="cursor: pointer"
                    >
                        <template #icon>
                            <Icon :icon="i < activeStep ? 'mdi:check' : step.icon" />
                        </template>
                    </NStep>
                </NSteps>

                <!-- Only the reading region scrolls; surrounding controls stay fixed. -->
                <div
                    :key="activeStep"
                    class="devo-reading-scroll"
                    tabindex="0"
                    role="region"
                    :aria-label="`${t(steps[activeStep].label)} devotion content`"
                >
                <div class="devo-content-area">
                    <div class="devo-content-accent" />
                    <div class="devo-content-inner">
                        <h3 class="devo-step-label">{{ $t(steps[activeStep].label) }}</h3>
                        <div class="devo-step-body" v-html="stepContent"></div>
                    </div>
                </div>

                </div>

                <div class="devo-bottom">
                <DailyDevotionalAd v-if="showAds" />

                <p v-if="saveError" role="alert" class="text-center text-red-500 mb-3">
                    {{ saveError }}
                </p>

                <!-- Navigation -->
                <div class="devo-nav">
                    <button
                        v-if="activeStep > 0"
                        class="devo-nav-btn"
                        @click="prevStep"
                    >
                        <Icon icon="mdi:arrow-left" class="text-sm" />
                        {{ $t('Back') }}
                    </button>
                    <span v-else />
                    <button
                        v-if="activeStep < steps.length - 1"
                        class="devo-nav-btn devo-nav-btn-primary"
                        @click="nextStep"
                    >
                        {{ $t('Next') }}
                        <Icon icon="mdi:arrow-right" class="text-sm" />
                    </button>
                    <button
                        v-else
                        class="devo-nav-btn devo-nav-btn-primary"
                        :disabled="saving"
                        @click="finishDevotion"
                    >
                        <Icon icon="mdi:check-circle" class="text-sm" />
                        {{ $t('Finish') }}
                    </button>
                </div>
                </div>
                </template>

                <!-- Completion-only view — today's devotion is done -->
                <div v-else class="devo-complete">
                    <CalibrationIntro @calibrate="showCalibration = true" />
                    <div class="devo-complete-badge">
                        <Icon icon="mdi:check-circle" />
                    </div>
                    <h2 class="devo-complete-title">{{ $t("Today's devotion complete!") }}</h2>
                    <p class="devo-complete-sub">
                        {{ $t('Come back later or tomorrow for your next devotion.') }}
                    </p>
                    <div class="devo-complete-next">
                        <Icon icon="mdi:calendar-arrow-right" class="text-sm" />
                        <span>{{ $t('Next devotion') }} · {{ tomorrowLabel }}</span>
                    </div>

                    <div class="devo-streak-count">{{ devotionStreak.currentStreak }}</div>
                    <div class="devo-streak-label">{{ $t('day streak') }}</div>
                    <div class="devo-streak-week">
                        <div
                            v-for="(d, i) in devotionStreak.weekDays"
                            :key="i"
                            class="devo-streak-day"
                        >
                            <span class="devo-streak-dow">{{ weekLabels[i] }}</span>
                            <span
                                class="devo-streak-pip"
                                :class="{ filled: d.completed, today: d.isToday }"
                            >
                                <Icon v-if="d.completed" icon="mdi:check" />
                                <template v-else>{{ d.date.getDate() }}</template>
                            </span>
                        </div>
                    </div>

                    <button class="devo-restart" @click="restartDevotion">
                        <Icon icon="mdi:refresh" class="text-sm" />
                        {{ $t('Start Devotion again') }}
                    </button>
                    <button type="button" class="devo-restart devo-restart-secondary" @click="showCalibration = true">
                        <Icon icon="mdi:tune-variant" class="text-sm" />
                        {{ t('devotionalCalibrate') }}
                    </button>
                </div>
                <div v-if="finished && showAds" class="devo-bottom">
                    <DailyDevotionalAd />
                </div>
            </template>
        </div>

        <CalibrationDialog v-model:show="showCalibration" />

        <!-- Verse Preview Modal -->
        <NModal v-model:show="showVerseModal" preset="card" class="verse-preview-modal" :style="{ maxWidth: '520px' }">
            <template #header>
                <div class="flex items-center gap-2">
                    <Icon icon="mdi:book-open-page-variant" class="text-[var(--primary-color)]" />
                    <span>{{ verseModalTitle }}</span>
                </div>
            </template>
            <div v-if="verseModalLoading" class="flex justify-center py-8">
                <NSpin size="small" />
            </div>
            <div v-else-if="verseModalTexts.length === 0" class="text-center opacity-50 py-6">
                Verse not found in your current Bible version.
            </div>
            <div v-else class="verse-preview-list">
                <div
                    v-for="(item, i) in verseModalTexts"
                    :key="i"
                    class="verse-preview-item"
                >
                    <div class="verse-preview-version">{{ item.version }}</div>
                    <div class="verse-preview-text" v-html="item.text"></div>
                </div>
            </div>
        </NModal>
    </div>
</template>

<style scoped src="./daily-devotional.css"></style>
