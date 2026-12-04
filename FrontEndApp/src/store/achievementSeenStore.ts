import axios from 'axios';
import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import { useAuthStore } from './authStore';
import {
    applyRemote,
    clearUploaded,
    mergeGuest,
    parseRecords,
    recordBadge,
    type AchievementRecords,
} from './achievementRecords';

const endpoint = `${import.meta.env.VITE_API_BASE_URL}/api/achievements/seen`;
const prefix = 'achievements_seen_v1_';
const baselinePrefix = 'achievements_seen_baseline_v1_';
/** The reserved key (TRACKING_STARTED in Views/Progress/badgeInbox.ts); never moves from a guest. */
const trackingStarted = 'tracking_started';
// The records' `earned` map holds the seen keys with their seen time.
const read = (owner: string) => parseRecords(localStorage.getItem(prefix + owner));
type RemoteSeen = { key: string; seen_at: string };

/**
 * Badge keys the user has already been shown (the new-badge dot and dialog), kept per owner with a
 * pending-upload set and synced to `/api/achievements/seen` — the same model as Discover badges — so
 * a badge celebrates once on whichever device shows it first. Only the main window starts it.
 */
export const useAchievementSeenStore = defineStore('achievementSeen', () => {
    const auth = useAuthStore();
    const ready = ref(false);
    const owner = computed(() => {
        if (!ready.value) return null;
        if (!auth.token) return 'guest';
        return auth.user?.id == null ? null : `user_${auth.user.id}`;
    });
    const isGuest = computed(() => owner.value === 'guest');
    const syncUnavailable = ref(false);
    const session = computed(() => (owner.value && auth.token ? `${owner.value}|${auth.token}` : null));
    const pulledFor = ref<string | null>(null);
    /** The account's seen list has been downloaded this session; false at once on an account change. */
    const pulled = computed(() => pulledFor.value !== null && pulledFor.value === session.value);
    const revision = ref(0);
    const records = computed(() => {
        void revision.value;
        return owner.value ? read(owner.value) : parseRecords(null);
    });
    const seen = computed(() => new Set(Object.keys(records.value.earned)));
    /** This device has taken its first-run baseline for the current owner. */
    const isBaselined = computed(() => {
        void revision.value;
        return owner.value !== null && localStorage.getItem(baselinePrefix + owner.value) !== null;
    });
    let generation = 0;
    let syncing: number | null = null;
    let again = false;

    function save(account: string, value: AchievementRecords) {
        localStorage.setItem(prefix + account, JSON.stringify(value));
        if (account === owner.value) revision.value++;
    }

    function start() {
        ready.value = true;
    }

    /** Marks [keys] seen for [account], if it is still the current owner. Never throws. */
    function markSeen(keys: readonly string[], account: string) {
        mark(keys, account, false);
    }

    /** markSeen plus this device's baseline flag, set after the keys are saved. */
    function completeBaseline(keys: readonly string[], account: string) {
        mark(keys, account, true);
    }

    function mark(keys: readonly string[], account: string, baseline: boolean) {
        try {
            if (account !== owner.value) return;
            const at = new Date().toISOString();
            const current = read(account);
            const next = keys.reduce((value, key) => recordBadge(value, key, at, account === 'guest'), current);
            if (next !== current) save(account, next);
            if (baseline) {
                localStorage.setItem(baselinePrefix + account, '1');
                revision.value++;
            }
            if (next !== current) void sync();
        } catch {
            // Storage full: the badges stay unseen and show again next time.
        }
    }

    function refresh() {
        if (document.visibilityState === 'visible') void sync();
    }

    /** Timer tick: only retries when something is waiting to upload. */
    function retry() {
        if (owner.value && Object.keys(read(owner.value).pending).length) refresh();
    }

    function refreshStorage(event: StorageEvent) {
        if (event.key === prefix + owner.value || event.key === baselinePrefix + owner.value) revision.value++;
    }

    /** Uploads pending keys, then merges the account's. A call made mid-sync is folded into that run. */
    async function sync() {
        const current = generation;
        if (syncing === current) {
            again = true;
            return;
        }
        syncing = current;
        try {
            do {
                again = false;
                await syncOnce(current);
            } while (again && current === generation);
        } finally {
            if (syncing === current) syncing = null;
        }
    }

    async function syncOnce(current: number) {
        const account = owner.value;
        const token = auth.token;
        if (!account || account === 'guest' || !token) return;
        const config = { headers: { Authorization: `Bearer ${token}` }, timeout: 15000 };
        try {
            for (;;) {
                const batch = Object.entries(read(account).pending).slice(0, 100);
                if (!batch.length) break;
                const { data: reply } = await axios.post(endpoint, {
                    seen: batch.map(([key, seen_at]) => ({ key, seen_at })),
                }, config);
                if (current !== generation) return;
                // A captive portal can answer 200 with a web page: only the API's reply means it arrived.
                if (reply?.status !== 'success') throw new Error('Seen upload failed');
                save(account, clearUploaded(read(account), batch));
            }
            const { data } = await axios.get<{ seen: RemoteSeen[] }>(endpoint, config);
            if (current !== generation) return;
            if (!Array.isArray(data?.seen)) throw new Error('Seen download failed');
            const remote = data.seen
                .filter((item) => typeof item?.key === 'string' && typeof item?.seen_at === 'string')
                .map(({ key, seen_at }) => ({ key, earned_at: seen_at }));
            save(account, applyRemote(read(account), remote));
            pulledFor.value = `${account}|${token}`;
            syncUnavailable.value = false;
        } catch {
            // Pending keys stay for reconnect, focus or the next timer tick.
            if (current === generation) syncUnavailable.value = true;
        }
    }

    /**
     * Signed-out seen keys join the account that signs in, except tracking_started (a guest's first
     * run says nothing about the account); the guest record and baseline are then cleared.
     */
    function adoptGuest(account: string) {
        const guest = read('guest');
        const flagged = localStorage.getItem(baselinePrefix + 'guest') !== null;
        const earned = Object.fromEntries(Object.entries(guest.earned).filter(([key]) => key !== trackingStarted));
        if (!Object.keys(guest.earned).length && !flagged) return;
        if (Object.keys(earned).length) save(account, mergeGuest({ earned, pending: {} }, read(account)));
        localStorage.removeItem(prefix + 'guest');
        localStorage.removeItem(baselinePrefix + 'guest');
    }

    watch([owner, () => auth.token], ([account], [previous]) => {
        generation++;
        syncUnavailable.value = false;
        if (account && account !== 'guest' && account !== previous) adoptGuest(account);
        void sync();
    });

    return {
        owner, isGuest, seen, pulled, isBaselined, syncUnavailable,
        start, sync, refresh, retry, refreshStorage, markSeen, completeBaseline,
    };
});
