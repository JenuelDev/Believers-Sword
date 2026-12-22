<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { NModal, NSpin } from 'naive-ui';
import { ArrowLeft24Regular, BookStar24Regular, ChevronRight24Regular, Flag24Regular, CloudOff24Regular, Person24Regular, Trophy24Regular } from '@vicons/fluent';
import { useI18n } from 'vue-i18n';
import { useStreakProgressStore } from '../../store/streakProgressStore';
import { useAchievementStore } from '../../store/achievementStore';
import type { StreakKind } from '../../util/streakCalendar';
import { badgeUrl, buildMission, dateLabel, kinds, type Badge, type Mission } from './achievements';
import { previewBadges } from './badgeRow';
import AchievementBadgeCard from './AchievementBadgeCard.vue';
import AchievementMissionCard from './AchievementMissionCard.vue';
import AchievementMissionDetails from './AchievementMissionDetails.vue';
import AchievementMilestoneProgress from './AchievementMilestoneProgress.vue';

import { useAuthStore } from '../../store/authStore';
import { earnedMilestoneCount, milestones, type MilestoneCounts } from './milestones';
import MilestoneShelf from './MilestoneShelf.vue';
import { discoverBadges } from './discover';
import DiscoverShelf from './DiscoverShelf.vue';
import NewBadgeDialog from './NewBadgeDialog.vue';
import HallOfFameSection from './HallOfFameSection.vue';
import type { EarnedBadge } from './badgeInbox';
import { canCelebrate, snapshotUnseen } from './newBadgeSteps';
import { useAchievementInboxStore } from '../../store/achievementInboxStore';
import { isPopupHash } from '../../util/popupWindow';

const { t } = useI18n();
const auth = useAuthStore();
const counts = ref<MilestoneCounts | null>(null);
const countsFailed = ref(false);
const milestoneCounts = computed<MilestoneCounts>(() => counts.value ?? {});
const milestonesEarned = computed(() => earnedMilestoneCount(milestoneCounts.value));
let request = 0;
async function refreshCounts() {
    const id = ++request;
    if (!window.isElectron && !auth.token) {
        counts.value = {};
        countsFailed.value = false;
        return;
    }
    try {
        const next = await window.browserWindow.countAchievementData();
        if (id !== request) return;
        counts.value = next;
        countsFailed.value = false;
    } catch {
        if (id === request) countsFailed.value = true;
    }
}
watch(() => [auth.user?.id, auth.token], () => {
    counts.value = null;
    countsFailed.value = false;
    void refreshCounts();
}, { immediate: true });
const progress = useStreakProgressStore();
const achievementStore = useAchievementStore();
const discoverEarned = computed(() => discoverBadges.filter((badge) => achievementStore.earned.has(badge.key)).length);
const browserOffline = ref(!navigator.onLine);
const updateOnline = () => { browserOffline.value = !navigator.onLine; };
const showOffline = computed(() => browserOffline.value || (progress.isReady && progress.syncUnavailable)
    || achievementStore.syncUnavailable);
function retrySync() {
    void progress.sync();
    void achievementStore.sync();
    void refreshCounts();
}
const router = useRouter();
const route = useRoute();
const filter = ref<StreakKind | 'milestones' | 'discover' | null>(null);
const section = ref<'badges' | 'missions' | 'fame'>('badges');
const contentScroll = ref<HTMLElement | null>(null);
const selectedBadge = ref<{ kind: StreakKind; badge: Badge } | null>(null);
const missions = computed(() => kinds.map((kind) =>
    buildMission(kind, Object.keys(progress.records.days[kind]), progress.today),
));
const earned = computed(() => missions.value.flatMap((mission) => mission.earned.map((badge) => ({ mission, badge }))));
const newlyEarned = ref(new Set<string>());
watch(earned, (badges, previous) => {
    const known = new Set(previous.map(({ badge }) => badge.art));
    newlyEarned.value = new Set(badges.map(({ badge }) => badge.art).filter((art) => !known.has(art)));
});
const filtered = computed(() => missions.value.filter((mission) => !filter.value || mission.kind === filter.value));
const total = computed(() => missions.value.reduce<number>((sum, mission) => sum + mission.badges.length,
    milestones.length + discoverBadges.length));
const featuredMission = computed(() => missions.value[0]);
const missionDetail = computed(() => missions.value.find(({ kind }) => kind === route.query.mission));
const badgeDetail = computed(() => {
    if (!selectedBadge.value) return null;
    const { kind, badge } = selectedBadge.value;
    const mission = missions.value.find((item) => item.kind === kind)!;
    return { badge, mission, date: mission.earnedOn.get(badge.days) };
});

// New badges: a dialog on Achievements itself, showing a snapshot of what is unseen. Closing it marks
// that snapshot seen for the owner it was shown to; a badge earned meanwhile then gets its own dialog.
const inbox = useAchievementInboxStore();
const celebration = ref<{ badges: EarnedBadge[]; owner: string } | null>(null);
watch([() => inbox.unseen, () => route.query.mission, celebration, selectedBadge], () => {
    if (!inbox.owner || !canCelebrate({
        unseen: inbox.unseen.length,
        missionOpen: !!route.query.mission,
        popup: isPopupHash(window.location.hash),
        showing: celebration.value !== null || selectedBadge.value !== null,
    })) return;
    celebration.value = { badges: snapshotUnseen(inbox.unseen), owner: inbox.owner };
}, { immediate: true });
function closeCelebration() {
    const shown = celebration.value;
    if (shown) inbox.markSeen(shown.badges, shown.owner);
    celebration.value = null;
}

function selectSection(value: 'badges' | 'missions' | 'fame') {
    if (section.value === value) return;
    section.value = value;
    contentScroll.value?.scrollTo(0, 0);
}
function openMission(mission: Mission) {
    void router.push({ name: 'StreakProgress', query: { ...route.query, mission: mission.kind } });
}
function closeMission() {
    const previous = router.options.history.state.back;
    if (typeof previous === 'string' && previous.split('?')[0] === route.path) {
        router.back();
        return;
    }
    const { mission: _mission, ...query } = route.query;
    void router.replace({ name: 'StreakProgress', query });
}
watch(() => route.query.mission, () => {
    selectedBadge.value = null;
    contentScroll.value?.scrollTo(0, 0);
});
onMounted(() => {
    void progress.sync();
    void achievementStore.sync();
    // A Milestone reached since the last focus celebrates on opening the page.
    void inbox.refreshCounts();
    window.addEventListener('focus', refreshCounts);
    window.addEventListener('online', refreshCounts);
    window.addEventListener('highlights-refreshed', refreshCounts);
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
});
onUnmounted(() => {
    request++;
    window.removeEventListener('focus', refreshCounts);
    window.removeEventListener('online', refreshCounts);
    window.removeEventListener('highlights-refreshed', refreshCounts);
    window.removeEventListener('online', updateOnline);
    window.removeEventListener('offline', updateOnline);
});
</script>

<template>
    <main class="achievement-view">
        <div ref="contentScroll" class="achievement-scroll" tabindex="0" role="region" :aria-label="t('streakProgress')">
            <div class="achievement-content">
                <header class="achievement-page-heading">
                    <button v-if="route.query.mission" class="achievement-back" type="button" :aria-label="t('achievementBack')" @click="closeMission">
                        <ArrowLeft24Regular aria-hidden="true" />
                    </button>
                    <h1>{{ t(missionDetail ? `achievementMission_${missionDetail.kind}` : 'streakProgress') }}</h1>
                </header>
                <div v-if="showOffline" class="achievement-notice" role="status">
                    <CloudOff24Regular aria-hidden="true" />
                    <p>{{ t('achievementOffline') }}</p>
                    <button class="achievement-solid-button" type="button" @click="retrySync">{{ t('achievementRetry') }}</button>
                </div>
                <button v-if="achievementStore.isGuest && section !== 'fame'" class="achievement-notice achievement-notice-link" type="button"
                    @click="router.push({ name: 'Login' })">
                    <Person24Regular aria-hidden="true" />
                    <p>{{ t('achievementSignInToSave') }}</p>
                    <ChevronRight24Regular aria-hidden="true" />
                </button>
                <div v-if="!progress.isReady" class="achievement-empty-state"><NSpin /></div>
                <template v-else-if="route.query.mission">
                    <AchievementMissionDetails v-if="missionDetail" :mission="missionDetail"
                        @badge="badge => selectedBadge = { kind: missionDetail!.kind, badge }" />
                    <p v-else class="achievement-empty-state">{{ t('achievementLoadError') }}</p>
                </template>
                <HallOfFameSection v-else-if="section === 'fame'" />
                <template v-else-if="section === 'missions'">
                    <h2 class="achievement-section-heading">{{ t('streakMissions') }}</h2>
                    <div class="achievement-mission-grid">
                        <AchievementMissionCard v-for="mission in missions" :key="mission.kind" :mission="mission"
                            @open="openMission(mission)" />
                    </div>
                </template>
                <template v-else>
                    <header class="achievement-hero sunrise-hero">
                        <h2>{{ t('achievementMine') }}</h2>
                        <p>{{ t('achievementEncouragement') }}</p>
                        <strong v-if="counts !== null">{{ t('achievementCount', { earned: earned.length + milestonesEarned + discoverEarned, total }) }}</strong>
                    </header>
                    <AchievementMissionCard :mission="featuredMission" summary @open="openMission(featuredMission)" />
                    <div class="achievement-filters">
                        <button type="button" :aria-pressed="filter === null" @click="filter = null">{{ t('achievementAll') }}</button>
                        <button v-for="kind in kinds" :key="kind" type="button" :aria-pressed="filter === kind"
                            @click="filter = kind">{{ t(`streakKind_${kind}`) }}</button>
                        <button type="button" :aria-pressed="filter === 'milestones'" @click="filter = 'milestones'">{{ t('achievementMilestoneShelf') }}</button>
                        <button type="button" :aria-pressed="filter === 'discover'" @click="filter = 'discover'">{{ t('achievementDiscoverShelf') }}</button>
                    </div>
                    <section v-for="(mission, index) in filtered" :key="mission.kind" class="achievement-collection">
                        <h2><button type="button" @click="openMission(mission)">{{ t(`achievementMission_${mission.kind}`) }} <span aria-hidden="true">›</span></button></h2>
                        <div v-if="filter" class="achievement-badge-grid">
                            <AchievementBadgeCard v-for="badge in mission.badges"
                                :key="badge.art" :mission="mission" :badge="badge" :animate="newlyEarned.has(badge.art)"
                                @open="selectedBadge = { kind: mission.kind, badge }" />
                        </div>
                        <div v-else class="achievement-badge-row">
                            <AchievementBadgeCard v-for="badge in previewBadges(mission.badges, mission.earned.length)" compact
                                :key="badge.art" :mission="mission" :badge="badge" :animate="newlyEarned.has(badge.art)"
                                @open="selectedBadge = { kind: mission.kind, badge }" />
                        </div>
                        <div v-if="index === 0 && !earned.length && counts !== null && !milestonesEarned && !discoverEarned" class="achievement-shelf-hint">
                            <p>{{ t('achievementEmpty') }}</p>
                            <button class="achievement-solid-button" type="button" @click="selectSection('missions')">{{ t('achievementExplore') }}</button>
                        </div>
                    </section>
                </template>
                <!-- All shows only earned cards (no shelf until one is earned); the filters and Missions list every card. -->
                <MilestoneShelf v-if="progress.isReady && !route.query.mission && section !== 'fame' && (section === 'missions' || filter === 'milestones'
                    || (!filter && (milestonesEarned > 0 || countsFailed)))"
                    :counts="milestoneCounts" :loading="counts === null" :failed="countsFailed"
                    :earned-only="section === 'badges' && !filter" @retry="refreshCounts" />
                <DiscoverShelf v-if="progress.isReady && !route.query.mission && section !== 'fame' && (section === 'missions' || filter === 'discover'
                    || (!filter && discoverEarned > 0))"
                    :earned="achievementStore.earned" :earned-only="section === 'badges' && !filter" />
            </div>
        </div>
        <nav v-if="!route.query.mission" class="achievement-section-menu" :aria-label="t('streakProgress')">
            <button type="button" :aria-pressed="section === 'badges'" @click="selectSection('badges')">
                <BookStar24Regular aria-hidden="true" />{{ t('streakMyBadges') }}
            </button>
            <button type="button" :aria-pressed="section === 'missions'" @click="selectSection('missions')">
                <Flag24Regular aria-hidden="true" />{{ t('streakMissions') }}
            </button>
            <button type="button" :aria-pressed="section === 'fame'" @click="selectSection('fame')">
                <Trophy24Regular aria-hidden="true" />{{ t('hallOfFameTab') }}
            </button>
        </nav>
        <NModal :show="badgeDetail !== null" preset="card" :title="badgeDetail ? t('streakBadgeDays', { count: badgeDetail.badge.days }) : ''"
            style="width: min(440px, 92vw); max-height: 85vh" content-style="overflow-y: auto; min-height: 0"
            @update:show="shown => { if (!shown) selectedBadge = null; }">
            <div v-if="badgeDetail" class="achievement-badge-detail" :data-kind="badgeDetail.mission.kind">
                <img :src="badgeUrl(badgeDetail.badge)" alt="">
                <strong>{{ t(`streakKind_${badgeDetail.mission.kind}`) }}</strong>
                <p>{{ t(`achievementRule_${badgeDetail.mission.kind}`, { count: badgeDetail.badge.days }) }}</p>
                <p v-if="badgeDetail.date" class="earned-status">{{ t('achievementUnlockedOn', { date: dateLabel(badgeDetail.date) }) }}</p>
                <AchievementMilestoneProgress v-else :mission="badgeDetail.mission" :badge="badgeDetail.badge" />
                <p>{{ t(`achievementPrompt_${badgeDetail.mission.kind}`) }}</p>
            </div>
        </NModal>
        <NewBadgeDialog :badges="celebration?.badges ?? []" @close="closeCelebration" />
    </main>
</template>

<style src="./achievements.css"></style>
