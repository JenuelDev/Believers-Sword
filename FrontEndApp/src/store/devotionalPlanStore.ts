import { defineStore } from 'pinia';
import { computed, ref, toRaw, watch } from 'vue';
import { useAuthStore } from './authStore';
import {
    createPlanSession,
    HOUR,
    planDayIndex,
    type DevotionalPlan,
    type PlanReading,
} from '../Views/DailyDevotional/calibration/plan';
import { planApi, type CalibrationOptions, type CalibrationRequest } from '../Views/DailyDevotional/calibration/planApi';

// The reader's calibrated devotional year (mobile DevotionalCalibrationProvider). Personal mode is on while there is a
// year; otherwise the bundled reading shows as always. The rules live in plan.ts's createPlanSession:
// - A guest's year (Electron only) comes from the public download and stays on this computer.
// - A signed-in reader's year is stored on the account, so every device shows the same reading. Electron keeps a copy
//   for offline use and fetches it again at most hourly; the web keeps it in memory and fetches it on each open (at
//   most once a minute).
// - Signing in uploads a guest year when the account has none; an account's year replaces it otherwise. Signing out
//   forgets the account's year. A failed request never removes a working year.

const INTRO_KEY = 'believers-sword.devotional-calibration-intro';

/** How old the web's year may be when the page opens. */
const WEB_MAX_AGE = 60_000;

export const useDevotionalPlanStore = defineStore('devotionalPlan', () => {
    const auth = useAuthStore();
    const plan = ref<DevotionalPlan | null>(null);
    const busy = ref(false);
    const error = ref<string | null>(null);
    const introDismissed = ref(localStorage.getItem(INTRO_KEY) === 'dismissed');
    const contentInEnglishOnly = ref(false);
    const loaded = ref(false);

    const isPersonal = computed(() => !!plan.value?.readings.length);
    // Not until this computer's year has been read, so a calibrated reader never sees it flash.
    const showIntro = computed(() => loaded.value && !isPersonal.value && !introDismissed.value);

    function sessionOwner(): string | null {
        if (!auth.token) return 'guest';
        const id = auth.user?.id;
        return id == null ? null : `user_${id}`;
    }

    const session = createPlanSession({
        api: planApi,
        storage: {
            // IPC clones its arguments: send a plain copy, never a reactive proxy.
            save: (year) => window.browserWindow.saveDevotionalPlan(JSON.parse(JSON.stringify(toRaw(year)))),
            clear: () => window.browserWindow.clearDevotionalPlan(),
        },
        session: () => ({ token: auth.token ?? null, owner: sessionOwner() }),
        load: () => window.browserWindow.getDevotionalPlan(),
        now: () => Date.now(),
        changed: (year) => {
            plan.value = year;
        },
    });
    watch(
        () => [auth.token, auth.user?.id],
        () => session.sessionChanged(),
    );

    /** Reads this computer's year (it shows at once) and starts following the session. Safe to call again. */
    async function start(): Promise<void> {
        await session.start();
        loaded.value = true;
    }

    /**
     * Waits for the session work under way, then fetches the account's year again when it is stale: an hour on
     * Electron, a minute on the web (`force`: always).
     */
    async function refresh(force = false) {
        await start();
        await session.refresh(force ? 0 : window.isElectron ? HOUR : WEB_MAX_AGE);
    }

    /** The options for `language`, or English's when that language has no published devotionals yet. */
    async function loadOptions(language: string): Promise<CalibrationOptions> {
        let options = await planApi.fetchOptions(language);
        if (options.publishedCount === 0 && language !== 'en') options = await planApi.fetchOptions('en');
        contentInEnglishOnly.value = language !== options.languageCode;
        return options;
    }

    const message = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));

    /** Builds the reader's year; false (and `error` set) when it failed, keeping any earlier year. */
    async function calibrate(request: CalibrationRequest): Promise<boolean> {
        busy.value = true;
        error.value = null;
        try {
            await session.calibrate(request);
            return true;
        } catch (reason) {
            error.value = message(reason);
            return false;
        } finally {
            busy.value = false;
        }
    }

    /** Back to the standard readings (on every device when signed in); false when that failed. */
    async function useStandard(): Promise<boolean> {
        error.value = null;
        try {
            await session.useStandard();
            return true;
        } catch (reason) {
            error.value = message(reason);
            return false;
        }
    }

    function dismissIntro() {
        localStorage.setItem(INTRO_KEY, 'dismissed');
        introDismissed.value = true;
    }

    /** Today's 0-based place in the year, or null in standard mode. */
    function todayIndex(today = new Date()): number | null {
        const year = plan.value;
        if (!year?.readings.length) return null;
        return planDayIndex(year.startDate, today, year.readings.length);
    }

    function todayReading(today = new Date()): PlanReading | null {
        const index = todayIndex(today);
        return index === null ? null : plan.value!.readings[index];
    }

    /** "Day n" of the year (1-based), or null in standard mode. */
    function todayNumber(today = new Date()): number | null {
        const index = todayIndex(today);
        return index === null ? null : index + 1;
    }

    return {
        plan,
        busy,
        error,
        contentInEnglishOnly,
        isPersonal,
        showIntro,
        start,
        refresh,
        loadOptions,
        calibrate,
        useStandard,
        dismissIntro,
        todayReading,
        todayNumber,
    };
});
