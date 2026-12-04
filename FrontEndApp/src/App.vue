<script setup lang="ts">
import {
    NConfigProvider,
    NDialogProvider,
    NNotificationProvider,
    NMessageProvider,
    darkTheme,
    NLayout,
    NLayoutSider,
    NMenu,
    NBadge,
    MenuOption,
} from 'naive-ui';
import ReadBible from './Views/ReadBible/ReadBible.vue';
import { useMenuStore } from './store/menu';
import { usePrayerStreakStore } from './store/prayerStreakStore';
import { useDevotionStreakStore } from './store/devotionStreakStore';
import { useStreakProgressStore } from './store/streakProgressStore';
import { useAchievementStore } from './store/achievementStore';
import { useAchievementSeenStore } from './store/achievementSeenStore';
import { useAchievementInboxStore } from './store/achievementInboxStore';
import { useNavBadgesStore } from './store/navBadgesStore';
import { onBeforeMount, onBeforeUnmount, onMounted, ref, watch, h } from 'vue';
import { useThemeStore } from './store/theme';
import TitleBar from './components/TitleBar/TitleBar.vue';
import Grow from './Views/Grow/Grow.vue';
import SESSION from './util/session';
import FooterComponent from './components/Footer/Footer.vue';
import { useMainStore } from './store/main';
import { useI18n } from 'vue-i18n';
import AboutModal from './components/About/AboutModal.vue';
import SettingsModal from './components/Settings/SettingsModal.vue';
import PlanModal from './components/PlanModal.vue';
import FeedbackModal from './components/FeedbackModal.vue';
import KeyboardShortcutsModal from './components/KeyboardShortcutsModal.vue';
import DonateModal from './components/Donate/DonateModal.vue';
import OnboardingDialog from './components/Onboarding/OnboardingDialog.vue';
import { useAuthStore } from './store/authStore';
import FlipBook from './Views/ReadBible/FlipBook/FlipBook.vue';
import VersionSelectModal from './Views/ReadBible/FlipBook/VersionSelectModal.vue';
import { useRoute, useRouter } from 'vue-router';
import { isPopupHash } from './util/popupWindow';
import { computed } from 'vue';

const route = useRoute();
const router = useRouter();
// Electron popup windows (Compare Verse, Bible Question) are known from the
// start URL, before the first navigation resolves.
const startsAsPopup = isPopupHash(window.location.hash);
const isPopupWindow = computed(() => startsAsPopup || route.name === 'CompareVerse' || route.name === 'BibleQuestion'
    || (!window.isElectron && route.name === 'Login'));

const isMounted = ref(false);
const authStore = useAuthStore();
const canShowOnboarding = computed(() => isMounted.value && !isPopupWindow.value &&
    (Boolean(window.isElectron) || authStore.isAuthenticated));

// On web: redirect to /login when the token is invalidated (e.g. 401 response)
watch(() => authStore.isAuthenticated, (authenticated) => {
    if (!authenticated && !window.isElectron) {
        router.push('/login');
    }
});
const isMenuCollapse = 'is-menu-collapse';
const menuStore = useMenuStore();
const themeStore = useThemeStore();
const prayerStreak = usePrayerStreakStore();
const devotionStreak = useDevotionStreakStore();
const navBadges = useNavBadgesStore();
const streakProgress = useStreakProgressStore();
const achievements = useAchievementStore();
const seenBadges = useAchievementSeenStore();
const inbox = useAchievementInboxStore();
let streakTimer: number | undefined;
const recordForeground = () => {
    if (!isPopupWindow.value && (window.isElectron || authStore.isAuthenticated)) streakProgress.visit();
};
watch(() => [authStore.user?.id, isPopupWindow.value], recordForeground);
const isSideBarCollapse = ref(true);
const savedLocaleKey = 'saveLanguageStorageKey';
const { locale, t } = useI18n();
useMainStore();

// Which sidebar entries should show a red dot: a pending daily activity, or a new badge.
function dotForKey(key: string): boolean {
    if (key === '/progress') return inbox.hasUnseen;
    if (key === '/prayer-list') return !prayerStreak.prayedToday && !navBadges.prayerVisitedToday;
    if (key === '/daily-devotional') return !devotionStreak.completedToday;
    if (key === '/games') return navBadges.showGamesDot;
    return false;
}

// Upper sidebar menu options, with the icon wrapped in an NBadge dot when the
// matching daily activity is pending. Mirrors the inline map previously in the
// template; moved here so the badge render lives in TS.
const upperMenuOptions = computed<MenuOption[]>(() =>
    menuStore.menuUpperTabs
        .filter((item) => menuStore.enableTab.includes(item.key))
        .map((item) => {
            const iconRender = themeStore.isDark ? item.iconDark : item.icon;
            return {
                label: t(item.label),
                key: item.key,
                icon: () =>
                    h(
                        NBadge,
                        { dot: true, show: dotForKey(item.key) },
                        { default: iconRender }
                    ),
            };
        })
);

function triggerSideBarCollapse(collapse: boolean) {
    isSideBarCollapse.value = collapse;
    SESSION.set(isMenuCollapse, collapse);
}

onBeforeMount(async () => {
    const savedLocale = SESSION.get(savedLocaleKey);
    if (savedLocale) locale.value = savedLocale;

    const isCollapseSideMenu = SESSION.get(isMenuCollapse);
    isSideBarCollapse.value =
        isCollapseSideMenu || typeof isCollapseSideMenu == 'boolean' ? isCollapseSideMenu : true;
});

onMounted(async () => {
    // Popups only show their own content: skip the main window's auth, sync,
    // streak and reminder start-up work so they open quickly.
    if (startsAsPopup) {
        isMounted.value = true;
        return;
    }

    // Initialize auth (token + user + sync state) on every app launch
    authStore.initAuth();

    // Drop AI insight/sermon cache entries older than 3 days (best-effort).

    streakProgress.start();
    recordForeground();
    window.addEventListener('focus', recordForeground);
    document.addEventListener('visibilitychange', recordForeground);
    window.addEventListener('online', streakProgress.refresh);
    window.addEventListener('storage', streakProgress.refreshStorage);
    streakTimer = window.setInterval(() => {
        streakProgress.refresh();
        achievements.retry();
        seenBadges.retry();
    }, 60000);
    achievements.start();
    window.addEventListener('focus', achievements.refresh);
    window.addEventListener('online', achievements.refresh);
    window.addEventListener('storage', achievements.refreshStorage);
    // The new-badge dot: seen badges (account-wide) and the earned badges not yet shown.
    seenBadges.start();
    window.addEventListener('focus', seenBadges.refresh);
    window.addEventListener('online', seenBadges.refresh);
    window.addEventListener('storage', seenBadges.refreshStorage);
    inbox.start();
    window.addEventListener('focus', inbox.refreshCounts);
    window.addEventListener('online', inbox.refreshCounts);
    window.addEventListener('highlights-refreshed', inbox.refreshCounts);

    // Count opening/focusing the app as activity so reminders reset.
    pingReminderActivity();
    window.addEventListener('focus', pingReminderActivity);

    isMounted.value = true;
});

const pingReminderActivity = () => {
    void window.browserWindow?.reminderRecordActivity?.();
};

onBeforeUnmount(() => {
    window.removeEventListener('focus', pingReminderActivity);
    window.removeEventListener('focus', recordForeground);
    document.removeEventListener('visibilitychange', recordForeground);
    window.removeEventListener('online', streakProgress.refresh);
    window.removeEventListener('storage', streakProgress.refreshStorage);
    window.removeEventListener('focus', achievements.refresh);
    window.removeEventListener('online', achievements.refresh);
    window.removeEventListener('storage', achievements.refreshStorage);
    window.removeEventListener('focus', seenBadges.refresh);
    window.removeEventListener('online', seenBadges.refresh);
    window.removeEventListener('storage', seenBadges.refreshStorage);
    window.removeEventListener('focus', inbox.refreshCounts);
    window.removeEventListener('online', inbox.refreshCounts);
    window.removeEventListener('highlights-refreshed', inbox.refreshCounts);
    window.clearInterval(streakTimer);
});
</script>
<template>
    <NConfigProvider
        :theme-overrides="themeStore.themeOverrides"
        :theme="themeStore.isDark ? darkTheme : null"
    >
        <NDialogProvider>
            <NNotificationProvider>
                <NMessageProvider>
                    <!-- Popup windows (e.g. Compare Verse) — no sidebar/titlebar/footer -->
                    <RouterView v-if="isPopupWindow" />

                    <NLayout v-else class="app-shell opacity-0 transition-all transform scale-50" content-style="display: flex; flex-direction: column; height: 100%; overflow: hidden" :class="{'!opacity-100 !scale-100': isMounted}">
                        <TitleBar class="h-[var(--header-height)] shrink-0" />
                        <NLayout class="app-workspace" style="flex: 1 1 0; min-height: 0" has-sider>
                            <NLayoutSider
                                bordered
                                :collapsed="isSideBarCollapse"
                                show-trigger="bar"
                                collapse-mode="width"
                                :collapsed-width="50"
                                :width="180"
                                :native-scrollbar="false"
                                :inverted="false"
                                :default-collapsed="true"
                                class="side-bar-menu h-full"
                                :on-update:collapsed="triggerSideBarCollapse"
                            >
                                <div class="flex flex-col justify-between h-full">
                                    <NMenu
                                        :value="menuStore.menuSelected"
                                        :on-update:value="(key: string, item: MenuOption) => {
                                        menuStore.setMenu(key);
                                    }"
                                        :inverted="false"
                                        :collapsed-icon-size="20"
                                        :indent="15"
                                        :options="upperMenuOptions"
                                    />
                                    <NMenu
                                        :value="menuStore.menuSelected"
                                        :on-update:value="
                                        (key: string, item: MenuOption) => {
                                            menuStore.setMenu(key);
                                        }"
                                        :inverted="false"
                                        :collapsed-icon-size="20"
                                        :indent="15"
                                        :options="
                                            menuStore.bottomMenuTabs.map((item) => ({
                                                label: $t(item.label),
                                                key: item.key,
                                                icon: item.icon,
                                            }))
                                        "
                                    />
                                </div>
                            </NLayoutSider>
                            <NLayout class="h-full">
                                <ReadBible
                                    v-show="
                                        menuStore.isRouter == false &&
                                        menuStore.menuSelected == 'read-bible'
                                    "
                                />
                                <Grow
                                    v-show="
                                        menuStore.isRouter == false &&
                                        menuStore.menuSelected == 'grow'
                                    "
                                />
                                <div class="h-[100%]" v-show="menuStore.isRouter == true">
                                    <RouterView />
                                </div>
                            </NLayout>
                        </NLayout>
                        <FooterComponent class="h-[var(--footer-height)] shrink-0" size="tiny" />
                    </NLayout>
                    <AboutModal />
                    <SettingsModal />
                    <VersionSelectModal />
                    <FlipBook />
                    <PlanModal />
                    <FeedbackModal />
                    <KeyboardShortcutsModal />
                    <DonateModal />
                    <OnboardingDialog :eligible="canShowOnboarding" />
                </NMessageProvider>
            </NNotificationProvider>
        </NDialogProvider>
    </NConfigProvider>
</template>
<style lang="scss">
.app-shell {
    height: 100vh;
    height: 100dvh;
    overflow: hidden;
}

.side-bar-menu {
    .n-scrollbar-content {
        height: 100%;
    }
    .n-menu-item {
        height: 40px;
        transition: height 0.3s;
    }
    .n-menu--collapsed {
        .n-menu-item {
            height: 30px;
        }
    }
    .n-layout-toggle-bar {
        // background-color: var(--theme-bg-main, transparent) !important;
        // border-color: var(--theme-border, transparent) !important;
        
        // &:hover {
        //     background-color: var(--theme-bg-soft, transparent) !important;
        // }
        
        .n-layout-toggle-bar__top,
        .n-layout-toggle-bar__bottom {
            background-color: var(--theme-text, currentColor) !important;
        }
    }
}
</style>
