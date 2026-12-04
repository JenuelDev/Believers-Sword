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
    type RemoteBadge,
} from './achievementRecords';

const endpoint = `${import.meta.env.VITE_API_BASE_URL}/api/achievements`;
const prefix = 'achievements_v1_';
const read = (owner: string) => parseRecords(localStorage.getItem(prefix + owner));

/**
 * Discover badges, kept per owner (`guest` / `user_<id>`) with a pending-upload set and synced to
 * `/api/achievements` — the same model as streak progress. Guest badges move to the first account
 * that signs in. Only the main window starts it; elsewhere `record` is a no-op.
 */
export const useAchievementStore = defineStore('achievements', () => {
    const auth = useAuthStore();
    const ready = ref(false);
    const owner = computed(() => {
        if (!ready.value) return null;
        if (!auth.token) return 'guest';
        return auth.user?.id == null ? null : `user_${auth.user.id}`;
    });
    const isReady = computed(() => owner.value !== null);
    const isGuest = computed(() => owner.value === 'guest');
    const syncUnavailable = ref(false);
    const session = computed(() => (owner.value && auth.token ? `${owner.value}|${auth.token}` : null));
    const pulledFor = ref<string | null>(null);
    /** The account's badges have been downloaded this session; false at once on an account change. */
    const pulled = computed(() => pulledFor.value !== null && pulledFor.value === session.value);
    const revision = ref(0);
    const records = computed(() => {
        void revision.value;
        return owner.value ? read(owner.value) : parseRecords(null);
    });
    const earned = computed(() => new Set(Object.keys(records.value.earned)));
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

    /** Called from feature handlers: never throws into them (e.g. storage full). */
    function record(key: string) {
        try {
            const account = owner.value;
            if (!account) return;
            const current = read(account);
            const next = recordBadge(current, key, new Date().toISOString(), account === 'guest');
            if (next === current) return;
            save(account, next);
            void sync();
        } catch {
            // The badge is retried the next time the user does the thing.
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
        if (event.key === prefix + owner.value) revision.value++;
    }

    /** Uploads pending badges, then merges the account's. A call made mid-sync is folded into that run. */
    async function sync() {
        const session = generation;
        if (syncing === session) {
            again = true;
            return;
        }
        syncing = session;
        try {
            do {
                again = false;
                await syncOnce(session);
            } while (again && session === generation);
        } finally {
            if (syncing === session) syncing = null;
        }
    }

    async function syncOnce(session: number) {
        const account = owner.value;
        const token = auth.token;
        if (!account || account === 'guest' || !token) return;
        const config = { headers: { Authorization: `Bearer ${token}` }, timeout: 15000 };
        try {
            for (;;) {
                const batch = Object.entries(read(account).pending).slice(0, 100);
                if (!batch.length) break;
                const { data: reply } = await axios.post(endpoint, {
                    achievements: batch.map(([key, earned_at]) => ({ key, earned_at })),
                }, config);
                if (session !== generation) return;
                // A captive portal can answer 200 with a web page: only the API's reply means it arrived.
                if (reply?.status !== 'success') throw new Error('Achievement upload failed');
                save(account, clearUploaded(read(account), batch));
            }
            const { data } = await axios.get<{ achievements: RemoteBadge[] }>(endpoint, config);
            if (session !== generation) return;
            if (!Array.isArray(data?.achievements)) throw new Error('Achievement download failed');
            save(account, applyRemote(read(account), data.achievements));
            pulledFor.value = `${account}|${token}`;
            syncUnavailable.value = false;
        } catch {
            // Pending badges stay for reconnect, focus or the next timer tick.
            if (session === generation) syncUnavailable.value = true;
        }
    }

    /** Signed-out badges join the account that signs in; the guest record is then cleared. */
    function adoptGuest(account: string) {
        const guest = read('guest');
        if (!Object.keys(guest.earned).length) return;
        save(account, mergeGuest(guest, read(account)));
        localStorage.removeItem(prefix + 'guest');
    }

    watch([owner, () => auth.token], ([account], [previous]) => {
        generation++;
        syncUnavailable.value = false;
        if (account && account !== 'guest' && account !== previous) adoptGuest(account);
        void sync();
    });

    watch([owner, () => auth.isSyncEntitled], ([account, entitled]) => {
        if (account && account !== 'guest' && entitled) record('sync_subscriber');
    });

    return { earned, isReady, isGuest, syncUnavailable, pulled, start, record, sync, refresh, retry, refreshStorage };
});
