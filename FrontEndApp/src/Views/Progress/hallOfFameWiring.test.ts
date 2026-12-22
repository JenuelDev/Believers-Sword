import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (file: string) => {
    const url = new URL(file, import.meta.url);
    return existsSync(url) ? readFileSync(url, 'utf8') : '';
};
const page = read('./StreakProgress.vue');
const fame = read('./HallOfFame.vue');
const section = read('./HallOfFameSection.vue');
const journey = read('./JourneyHallOfFame.vue');
const body = (source: string, name: string) =>
    source.match(new RegExp(`(?:async )?function ${name}\\([^)]*\\)(?:: [^{]+)? \\{([\\s\\S]*?)\\n\\}`))?.[1] ?? '';
const load = body(fame, 'load');
const journeyLoad = body(journey, 'load');
const journeySync = body(journey, 'syncFirst');
const toggle = body(fame, 'toggleHidden');

test('the section menu has a Hall of Fame tab rendering HallOfFameSection', () => {
    assert.match(page, /import HallOfFameSection from '\.\/HallOfFameSection\.vue';/);
    assert.match(page, /const section = ref<'badges' \| 'missions' \| 'fame'>\('badges'\);/);
    assert.match(page, /<button type="button" :aria-pressed="section === 'fame'" @click="selectSection\('fame'\)">\s*<Trophy24Regular aria-hidden="true" \/>\{\{ t\('hallOfFameTab'\) \}\}/);
    assert.match(page, /<HallOfFameSection v-else-if="section === 'fame'" \/>/);
    assert.ok(page.indexOf('<HallOfFameSection ') > page.indexOf('v-else-if="route.query.mission"'), 'an open mission wins');
});

test('the save-your-badges notice and the badge shelves stay off the Hall of Fame tab', () => {
    assert.match(page, /<button v-if="achievementStore\.isGuest && section !== 'fame'" class="achievement-notice achievement-notice-link"/);
    assert.match(page, /<MilestoneShelf v-if="progress\.isReady && !route\.query\.mission && section !== 'fame' &&/);
    assert.match(page, /<DiscoverShelf v-if="progress\.isReady && !route\.query\.mission && section !== 'fame' &&/);
});

test('HallOfFame syncs streak days before loading the board and rank', () => {
    const synced = load.indexOf('await progress.sync()');
    assert.ok(synced >= 0, 'awaits progress.sync()');
    assert.ok(load.indexOf('fetchBoard(') > synced, 'board after the sync');
    assert.ok(load.indexOf('fetchMe(') > synced, 'rank after the sync');
});

test('HallOfFame keeps only the newest load and reloads when the account changes', () => {
    assert.match(load, /const id = \+\+loadId;/);
    assert.match(load, /if \(id !== loadId\) return;/);
    assert.match(fame, /watch\(\(\) => auth\.token, \(\) => \{[\s\S]*?me\.value = null;[\s\S]*?void load\(\);[\s\S]*?\}, \{ immediate: true \}\);/);
});

test('Hide my name is disabled while saving, reverts on failure and then reloads', () => {
    assert.match(toggle, /if \(saving\.value \|\| !token\) return;/);
    const recovery = toggle.slice(toggle.indexOf('} catch {'));
    assert.match(recovery, /hidden\.value = previous;/);
    assert.match(recovery, /hideFailed\.value = true;/);
    assert.match(recovery, /void load\(\);/, 'reloads: the save may have reached the server');
    assert.match(fame, /<NSwitch[^>]*:value="hidden \?\? me\.hidden"[^>]*:disabled="saving"/);
});

test('a failed refresh keeps the list', () => {
    const recovery = load.slice(load.lastIndexOf('} catch {'));
    assert.ok(load.includes('board.value = nextBoard;'), 'replaced on success');
    assert.ok(!recovery.includes('board.value'), 'kept on failure');
    assert.match(fame, /<template v-if="board === null">/);
});

test('the Hall of Fame tab switches between the Streaks and Journey boards', () => {
    assert.match(section, /const board = ref<'streaks' \| 'journey'>\('streaks'\);/);
    assert.match(section, /:aria-pressed="board === 'streaks'"[^>]*>\{\{ t\('journeyFameStreaks'\) \}\}/);
    assert.match(section, /:aria-pressed="board === 'journey'"[^>]*>\{\{ t\('journeyFameJourney'\) \}\}/);
    assert.match(section, /<HallOfFame v-if="board === 'streaks'" \/>\s*<JourneyHallOfFame v-else \/>/);
});

test('JourneyHallOfFame sends pending progress for at most 4 seconds, then loads the board and rank', () => {
    assert.match(journey, /const SYNC_WAIT_MS = 4000;/);
    assert.ok(journeySync.indexOf('journey.start()') >= 0 && journeySync.indexOf('journey.start()') < journeySync.indexOf('journey.sync()'), 'starts before syncing');
    assert.match(journeySync, /Promise\.race\(/);
    assert.match(journeySync, /\} catch \{/);
    const synced = journeyLoad.indexOf('await syncFirst()');
    assert.ok(synced >= 0, 'awaits syncFirst()');
    assert.ok(journeyLoad.indexOf('fetchFameBoard(chosen)') > synced, 'board after the sync');
    assert.ok(journeyLoad.indexOf('fetchFameMe(token, chosen)') > synced, 'rank after the sync');
});

test('JourneyHallOfFame keeps only the newest load and reloads on period or account change', () => {
    assert.match(journeyLoad, /const id = \+\+loadId;/);
    assert.match(journeyLoad, /if \(id !== loadId\) return;/);
    assert.match(journey, /const period = ref<JourneyFamePeriod>\('week'\);/);
    assert.match(journey, /watch\(\[period, \(\) => auth\.token\], \(\) => \{[\s\S]*?void load\(\);[\s\S]*?\}, \{ immediate: true \}\);/);
    assert.doesNotMatch(journey, /NSwitch|setHidden/, 'Hide my name stays on the streak board');
});
