import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import { useAuthStore } from './authStore';
import { useStreakProgressStore } from './streakProgressStore';
import { useAchievementStore } from './achievementStore';
import { useAchievementSeenStore } from './achievementSeenStore';
import {
    TRACKING_STARTED,
    baselineKeys,
    earnedBadges,
    unseenBadges,
    type EarnedBadge,
} from '../Views/Progress/badgeInbox';
import type { MilestoneCounts } from '../Views/Progress/milestones';
import { streakKinds, streakStats } from '../util/streakCalendar';
import catalog from '../assets/streak_badges/milestones.json';

/**
 * Earned badges the user has not been shown yet: drives the sidebar dot and the Achievements dialog.
 * Takes each device's one-time baseline (so an update never celebrates old badges) and stays empty
 * until that baseline is in. Mirrors mobile's AchievementInboxProvider. Main window only.
 */
export const useAchievementInboxStore = defineStore('achievementInbox', () => {
    const auth = useAuthStore();
    const progress = useStreakProgressStore();
    const discoveries = useAchievementStore();
    const seen = useAchievementSeenStore();
    const ready = ref(false);
    const counts = ref<MilestoneCounts | null>(null);
    /** `auth.cloudPulls` when the shown counts were read: they are current only if it still matches. */
    const countedAt = ref<number | null>(null);
    let request = 0;

    /** Reloads the Milestones counts. The newest load wins; a failed one leaves the inbox waiting. */
    async function refreshCounts() {
        if (!ready.value) return;
        const id = ++request;
        const at = auth.cloudPulls;
        if (!window.isElectron && !auth.token) {
            // A signed-out web visitor has no collections to count.
            counts.value = {};
            countedAt.value = at;
            return;
        }
        try {
            const next = await window.browserWindow.countAchievementData();
            if (id !== request) return;
            counts.value = next;
            countedAt.value = at;
        } catch {
            // Retried on focus, reconnect and the next highlight change.
        }
    }

    const owner = computed(() => seen.owner);
    const missions = computed(() => streakKinds.map((kind) => {
        const best = streakStats(Object.keys(progress.records.days[kind]), progress.today).best;
        return { kind, earned: catalog[kind].filter((badge) => best >= badge.days) };
    }));
    /** Every earned badge, once the local sources have loaded; null before. */
    const earned = computed(() => (owner.value && counts.value && progress.loaded && discoveries.isReady
        ? earnedBadges(missions.value, counts.value, discoveries.earned)
        : null));
    /**
     * Every source has loaded for the owner and the counts are current: for an account, each pull
     * has succeeded, including this session's desktop cloud download (free accounts download too;
     * the web reads the account's own data), and the counts were read after it.
     */
    const canBaseline = computed(() => countedAt.value === auth.cloudPulls && (owner.value === 'guest' || (
        progress.pulled && discoveries.pulled && seen.pulled && (!window.isElectron || auth.cloudPulled))));
    /** Earned badges not yet shown, in dialog order. Empty until baselined. */
    const unseen = computed<EarnedBadge[]>(() => (earned.value && seen.isBaselined
        ? unseenBadges(earned.value, seen.seen)
        : []));
    const hasUnseen = computed(() => unseen.value.length > 0);

    /** Marks [badges] seen for [account], the owner they were shown for (read `owner` with `unseen`). */
    function markSeen(badges: readonly EarnedBadge[], account: string) {
        seen.markSeen(badges.map((badge) => badge.key), account);
    }

    function start() {
        ready.value = true;
        void refreshCounts();
    }

    watch([earned, canBaseline, () => seen.isBaselined], () => {
        const account = owner.value;
        const list = earned.value;
        if (!account || !list || seen.isBaselined || !canBaseline.value) return;
        seen.completeBaseline(baselineKeys(list, seen.seen.has(TRACKING_STARTED)), account);
    });

    // A finished download changes the local collections.
    watch(() => auth.cloudPulls, () => { void refreshCounts(); });

    // The web counts the signed-in account's collections.
    watch(() => [auth.user?.id, auth.token], () => {
        counts.value = null;
        void refreshCounts();
    });

    return { unseen, hasUnseen, owner, start, refreshCounts, markSeen };
});
