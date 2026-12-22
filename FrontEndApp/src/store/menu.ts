import { useMainStore } from './main';
import { defineStore } from 'pinia';
import { useRouter } from 'vue-router';
import { onBeforeMount, ref, watch } from 'vue';
import session from './../util/session';
import { renderNIcon } from '../util/helper';
import {
    Book24Filled,
    Person24Filled,
    Settings24Filled,
    HeartCircle24Filled,
    Book24Regular,
    Person24Regular,
    HeartCircle24Regular,
    Settings24Regular,
    BookStar24Regular,
    BookStar24Filled,
    Sparkle24Regular,
    Sparkle24Filled,
    CompassNorthwest24Regular,
    CompassNorthwest24Filled,
    LeafTwo24Regular,
    LeafTwo24Filled,
} from '@vicons/fluent';
import { PrayingHands } from '@vicons/fa';

export const useMenuStore = defineStore('useMenuStore', () => {
    const menuSelected = ref<string>('read-bible');
    const router = useRouter();
    const isRouter = ref<boolean>(false);
    const menuSessionKey = 'menu-session';
    const mainStore = useMainStore();

    // tabs
    const menuUpperTabs = ref([
        {
            label: 'read-bible',
            key: 'read-bible',
            icon: renderNIcon(Book24Regular),
            iconDark: renderNIcon(Book24Filled),
        },
        {
            label: 'Grow',
            key: 'grow',
            icon: renderNIcon(LeafTwo24Regular),
            iconDark: renderNIcon(LeafTwo24Filled),
        },
        {
            label: 'Prayer List',
            key: '/prayer-list',
            icon: renderNIcon(PrayingHands),
            iconDark: renderNIcon(PrayingHands),
        },
        {
            label: 'Daily Devotional',
            key: '/daily-devotional',
            icon: renderNIcon(BookStar24Regular),
            iconDark: renderNIcon(BookStar24Filled),
        },
        {
            label: 'streakProgress',
            key: '/progress',
            icon: renderNIcon(Sparkle24Regular),
            iconDark: renderNIcon(Sparkle24Filled),
        },
        {
            // The Bible Journey, with the classic games kept as its Practice tab.
            label: 'journeyTabTitle',
            key: '/games',
            icon: renderNIcon(CompassNorthwest24Regular),
            iconDark: renderNIcon(CompassNorthwest24Filled),
        },
    ]);

    const bottomMenuTabs = ref([
        // {
        //     label: 'Profile',
        //     key: '/profile',
        //     icon: renderNIcon(Person24Regular),
        //     iconDark: renderNIcon(Person24Filled),
        // },
        // {
        //     label: 'Donate',
        //     key: 'donate-modal',
        //     icon: renderNIcon(HeartCircle24Regular),
        //     iconDark: renderNIcon(HeartCircle24Filled),
        // },
        {
            label: 'Settings',
            key: '/settings-page',
            icon: renderNIcon(Settings24Regular),
            iconDark: renderNIcon(Settings24Filled),
        },
    ]);

    const localSavedTabsKey = 'localSavedTabsKey';
    const enableTab = ref([
        'read-bible',
        'grow',
        '/prayer-list',
        '/daily-devotional',
        // '/profile',
        '/settings-page',
        '/donate-page',
        '/progress',
        '/games',
    ]);
    watch(
        () => enableTab.value,
        async (val) => {
            if (!val.includes(menuSelected.value)) await setMenu('read-bible');
            session.set(localSavedTabsKey, val);
        },
        { deep: true }
    );

    function setMenuWithNoRoute(menu: string) {
        menuSelected.value = menu;
        isRouter.value = false;
        session.set(menuSessionKey, {
            isRouter: isRouter.value,
            menuSelected: menuSelected.value,
        });
    }

    async function setMenuWithRoute(menu: string, destination = menu) {
        menuSelected.value = menu;
        isRouter.value = true;
        session.set(menuSessionKey, {
            isRouter: isRouter.value,
            menuSelected: menuSelected.value,
        });
        await router.push(destination);
    }

    async function setMenu(menu: string) {
        if (menu == '/settings-page') {
            mainStore.settingsTab = 'General';
            mainStore.showSettings = true;
            return;
        }

        if (menu == 'donate-modal') {
            window.browserWindow.openDonateWindow();
            return;
        }

        // Skip only when both the key and the router-mode are already correct.
        // If isRouter is true but we're navigating to a v-show key, we still need
        // setMenuWithNoRoute to flip isRouter back to false.
        if (menu == menuSelected.value && !isRouter.value) return;
        else if (menu.includes('/')) await setMenuWithRoute(menu as any);
        else if (!menu.includes('/')) setMenuWithNoRoute(menu as any);
    }

    onBeforeMount(async () => {
        // for saved tabs
        let savedLocalTabsKey = session.get(localSavedTabsKey);
        if (savedLocalTabsKey) {
            // The AI Assistant was removed , strip it from existing saved
            // tab lists so nobody keeps a tab pointing at a dead route.
            if (savedLocalTabsKey.includes('/ai-assistant')) {
                savedLocalTabsKey = savedLocalTabsKey.filter(
                    (t: string) => t !== '/ai-assistant',
                );
                session.set(localSavedTabsKey, savedLocalTabsKey);
            }
            // Make games available to existing desktop and web profiles.
            if (!savedLocalTabsKey.includes('/games')) {
                savedLocalTabsKey.push('/games');
                session.set(localSavedTabsKey, savedLocalTabsKey);
            }
            // Sermons moved under the Grow hub: migrate saved tab lists.
            if (savedLocalTabsKey.includes('sermons')) {
                savedLocalTabsKey = Array.from(
                    new Set(savedLocalTabsKey.map((t: string) => (t === 'sermons' ? 'grow' : t)))
                );
                session.set(localSavedTabsKey, savedLocalTabsKey);
            }
            // '/create-sermon' was removed when sermons became a read-only
            // catalog. Strip it from saved tab lists, and move a saved
            // selection off it below , otherwise a returning user lands on a
            // route that no longer exists.
            if (savedLocalTabsKey.includes('/create-sermon')) {
                savedLocalTabsKey = savedLocalTabsKey.filter(
                    (t: string) => t !== '/create-sermon'
                );
                session.set(localSavedTabsKey, savedLocalTabsKey);
            }

            if (!savedLocalTabsKey.includes('/progress')) {
                savedLocalTabsKey.push('/progress');
                session.set(localSavedTabsKey, savedLocalTabsKey);
            }
            enableTab.value = savedLocalTabsKey;
        }

        if (router.currentRoute.value.name === 'StreakProgress') {
            await setMenuWithRoute('/progress', router.currentRoute.value.fullPath);
            return;
        }

        const savedMenu: { isRouter: boolean; menuSelected: string } | undefined | null = session.get(menuSessionKey);

        if (savedMenu) {
            // Sermons moved under the Grow hub: migrate saved selection.
            if (savedMenu.menuSelected === 'sermons') savedMenu.menuSelected = 'grow';
            // '/create-sermon' was removed when sermons became a read-only
            // catalog: move a saved selection off it too.
            if (savedMenu.menuSelected === '/create-sermon') savedMenu.menuSelected = 'grow';
            await setMenu(savedMenu.menuSelected);
            return;
        }
    });

    return {
        menuSelected,
        isRouter,
        setMenu,
        setMenuWithNoRoute,
        menuUpperTabs,
        bottomMenuTabs,
        enableTab,
    };
});
