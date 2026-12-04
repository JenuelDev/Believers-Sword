import axios from 'axios';
import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import { useAuthStore } from './authStore';
import { dayKey, streakKinds, type StreakKind } from '../util/streakCalendar';

type DayMap = Record<string, number>;
type Records = { days: Record<StreakKind, DayMap>; pending: DayMap };
type Snapshot = { days: Record<StreakKind, string[]>; prayer_seconds: DayMap };
const endpoint = `${import.meta.env.VITE_API_BASE_URL}/api/streak-progress`;
const prefix = 'streak_progress_v1_';

function read(owner: string): Records {
    const empty: Records = { days: { app_open: {}, prayer: {}, devotion: {} }, pending: {} };
    try {
        const raw = localStorage.getItem(prefix + owner);
        return raw ? JSON.parse(raw) as Records : empty;
    } catch {
        return empty;
    }
}

export const useStreakProgressStore = defineStore('streakProgress', () => {
    const auth = useAuthStore();
    const ready = ref(false);
    const today = ref(dayKey());
    const owner = computed(() => {
        if (!ready.value) return null;
        if (!auth.token) return 'guest';
        return auth.user?.id == null ? null : `user_${auth.user.id}`;
    });
    const isReady = computed(() => owner.value !== null);
    const syncUnavailable = ref(false);
    const session = computed(() => (owner.value && auth.token ? `${owner.value}|${auth.token}` : null));
    const pulledFor = ref<string | null>(null);
    /** The account's days have been downloaded this session; false at once on an account change. */
    const pulled = computed(() => pulledFor.value !== null && pulledFor.value === session.value);
    const revision = ref(0);
    const records = computed(() => {
        void revision.value;
        return owner.value ? read(owner.value) : read('unresolved');
    });
    /** Local days are complete: for a guest, the one-time copy of legacy prayer/devotion days is done. */
    const loaded = computed(() => {
        void revision.value;
        return isReady.value && (owner.value !== 'guest' || localStorage.getItem(prefix + 'guest_migrated') !== null);
    });
    let generation = 0;
    let syncing: number | null = null;
    let running: Promise<void> = Promise.resolve();
    let pendingVisit: string | null = null;
    let migration: Promise<void> | null = null;

    function save(account: string, value: Records) {
        localStorage.setItem(prefix + account, JSON.stringify(value));
        if (account === owner.value) revision.value++;
    }

    function start() {
        ready.value = true;
    }

    async function migrateGuest() {
        const marker = prefix + 'guest_migrated';
        if (localStorage.getItem(marker)) return;
        if (window.isElectron) {
            const [prayer, devotion] = await Promise.all([
                window.browserWindow.getPrayerDays(), window.browserWindow.getDevotionDays(),
            ]);
            const previous = read('guest');
            for (const row of prayer ?? []) previous.days.prayer[row.day] ??= row.duration ?? 0;
            for (const row of devotion ?? []) previous.days.devotion[row.day] ??= 0;
            save('guest', previous);
        }
        localStorage.setItem(marker, '1');
        revision.value++;
    }

    function record(kind: StreakKind, day = dayKey(), seconds = 0): string | null {
        const account = owner.value;
        if (!account) return null;
        const value = read(account);
        const days = value.days[kind];
        if (days[day] !== undefined && seconds <= 0) return day;
        days[day] = (days[day] ?? 0) + Math.max(0, Math.floor(seconds));
        if (account !== 'guest') value.pending[`${kind}/${day}`] = days[day];
        save(account, value);
        void sync();
        return day;
    }

    function visit() {
        if (document.visibilityState !== 'visible') return;
        today.value = dayKey();
        if (!owner.value) {
            pendingVisit = today.value;
            return;
        }
        record('app_open', today.value);
        void sync();
    }

    function refresh() {
        today.value = dayKey();
        if (document.visibilityState === 'visible') void sync();
    }

    function refreshStorage(event: StorageEvent) {
        if (event.key === prefix + owner.value) revision.value++;
    }

    /** Sends pending days, then pulls. A call while a sync runs waits for that sync. */
    function sync(): Promise<void> {
        if (syncing !== null && syncing === generation) return running;
        running = pushAndPull();
        return running;
    }

    async function pushAndPull() {
        const account = owner.value;
        const token = auth.token;
        const session = generation;
        if (!account || !token || syncing === session) return;
        syncing = session;
        const config = { headers: { Authorization: `Bearer ${token}` }, timeout: 15000 };
        try {
            while (session === generation) {
                const batch = Object.entries(read(account).pending).slice(0, 100);
                if (!batch.length) break;
                await axios.post(endpoint, {
                    days: batch.map(([key, seconds]) => {
                        const [kind, day] = key.split('/');
                        return { kind, day, ...(kind === 'prayer' ? { prayer_seconds: seconds } : {}) };
                    }),
                }, config);
                if (session !== generation) return;
                const current = read(account);
                for (const [key, seconds] of batch) {
                    if (current.pending[key] === seconds) delete current.pending[key];
                }
                save(account, current);
            }
            if (session !== generation) return;
            const { data } = await axios.get<Snapshot>(endpoint, config);
            if (session !== generation) return;
            const current = read(account);
            for (const kind of streakKinds) {
                for (const day of data.days[kind]) {
                    const seconds = kind === 'prayer' ? data.prayer_seconds[day] ?? 0 : 0;
                    current.days[kind][day] = Math.max(current.days[kind][day] ?? 0, seconds);
                }
            }
            save(account, current);
            pulledFor.value = `${account}|${token}`;
            syncUnavailable.value = false;
        } catch {
            if (session === generation) syncUnavailable.value = true;
            // Retain pending days for reconnect, focus, or the next timer tick.
        } finally {
            if (syncing === session) syncing = null;
        }
    }

    watch([owner, () => auth.token], () => {
        generation++;
        syncUnavailable.value = false;
        if (owner.value === 'guest' && !migration) {
            migration = migrateGuest().catch(() => { migration = null; });
        }
        if (owner.value && pendingVisit) {
            const day = pendingVisit;
            pendingVisit = null;
            record('app_open', day);
        }
        void sync();
    });

    return { records, today, isReady, loaded, pulled, syncUnavailable, start, visit, record, sync, refresh, refreshStorage };
});
