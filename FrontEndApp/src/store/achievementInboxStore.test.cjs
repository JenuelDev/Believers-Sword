const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vue = require('vue');

function load(file, dependencies) {
    const source = fs.readFileSync(path.join(__dirname, file), 'utf8')
        .replace('import.meta.env.VITE_API_BASE_URL', "'https://api.test'");
    const code = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText;
    const module = { exports: {} };
    new Function('require', 'module', 'exports', code)((name) => {
        if (!(name in dependencies)) throw new Error(`${file}: unexpected import ${name}`);
        return dependencies[name];
    }, module, module.exports);
    return module.exports;
}

const settle = async () => {
    for (let i = 0; i < 8; i++) await new Promise((resolve) => setImmediate(resolve));
};

function hold() {
    let release;
    const promise = new Promise((resolve) => { release = resolve; });
    return { promise, release };
}

const pinia = { defineStore: (_id, setup) => () => vue.reactive(setup()) };
const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, '../assets/streak_badges/milestones.json'), 'utf8'));
const milestones = load('../Views/Progress/milestones.ts', {});
const discover = load('../Views/Progress/discover.ts', {});
const badgeInbox = load('../Views/Progress/badgeInbox.ts', { './milestones': milestones, './discover': discover });
const streakCalendar = load('../util/streakCalendar.ts', {});
const records = load('achievementRecords.ts', {});

const today = '2026-12-04';
/** [n] consecutive days ending today. */
const run = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) =>
    [new Date(Date.parse(`${today}T00:00:00Z`) - i * 86_400_000).toISOString().slice(0, 10), 0]));

/** A fake `/api/achievements/seen` keeping keys per bearer token. */
function fakeServer() {
    const server = {
        accounts: new Map(),
        posted: [],
        offline: false,
        account(config) {
            const token = config.headers.Authorization;
            if (!server.accounts.has(token)) server.accounts.set(token, {});
            return server.accounts.get(token);
        },
        async post(_url, body, config) {
            if (server.offline) throw new Error('Network Error');
            for (const { key, seen_at } of body.seen) {
                server.posted.push(key);
                server.account(config)[key] ??= seen_at;
            }
            return { data: { status: 'success' } };
        },
        async get(_url, config) {
            if (server.offline) throw new Error('Network Error');
            return { data: { seen: Object.entries(server.account(config)).map(([key, seen_at]) => ({ key, seen_at })) } };
        },
    };
    return server;
}

/**
 * The real inbox and seen stores; fake streak and Discover stores, auth and counts. A signed-in
 * fixture starts with every pull done, as after a good launch.
 */
function fixture({ signedIn = false, server = fakeServer(), electron = true, cloud = signedIn } = {}) {
    const saved = new Map();
    global.localStorage = {
        getItem: (key) => saved.get(key) ?? null,
        setItem: (key, value) => saved.set(key, String(value)),
        removeItem: (key) => saved.delete(key),
    };
    global.document = { visibilityState: 'visible' };
    const counts = { highlights: 0, notes: 0, clipNotes: 0, bookmarks: 0, error: null, hold: null };
    global.window = {
        isElectron: electron,
        browserWindow: {
            async countAchievementData() {
                const snapshot = { highlights: counts.highlights, notes: 0, clipNotes: 0, bookmarks: 0 };
                const wait = counts.hold;
                if (wait) await wait.promise;
                if (counts.error) throw counts.error;
                return snapshot;
            },
        },
    };
    const auth = vue.reactive({
        token: signedIn ? 't1' : null, user: signedIn ? { id: 1 } : null,
        cloudPulled: cloud, cloudPulls: 0,
    });
    const progress = vue.reactive({
        isReady: true, loaded: true, pulled: signedIn, today,
        records: { days: { app_open: {}, prayer: {}, devotion: {} } },
    });
    const discoveries = vue.reactive({ isReady: true, pulled: signedIn, earned: new Set() });
    const { useAchievementSeenStore } = load('achievementSeenStore.ts', {
        axios: { post: (...args) => server.post(...args), get: (...args) => server.get(...args) },
        pinia, vue,
        './authStore': { useAuthStore: () => auth },
        './achievementRecords': records,
    });
    const seen = useAchievementSeenStore();
    const { useAchievementInboxStore } = load('achievementInboxStore.ts', {
        pinia, vue,
        './authStore': { useAuthStore: () => auth },
        './streakProgressStore': { useStreakProgressStore: () => progress },
        './achievementStore': { useAchievementStore: () => discoveries },
        './achievementSeenStore': { useAchievementSeenStore: () => seen },
        '../Views/Progress/badgeInbox': badgeInbox,
        '../util/streakCalendar': streakCalendar,
        '../assets/streak_badges/milestones.json': catalog,
    });
    const inbox = useAchievementInboxStore();
    seen.start();
    inbox.start();
    return {
        inbox, seen, progress, discoveries, auth, counts, server, saved,
        keys: () => inbox.unseen.map((badge) => badge.key),
        signIn(id) {
            Object.assign(auth, { token: `t${id}`, user: { id } });
        },
        /** A cloud download finished for this session. */
        pulledCloud() {
            Object.assign(auth, { cloudPulled: true, cloudPulls: auth.cloudPulls + 1 });
        },
        async setHighlights(n) {
            counts.highlights = n;
            await inbox.refreshCounts();
            await settle();
        },
    };
}

test('existing badges are baselined, not celebrated', async () => {
    const f = fixture();
    f.progress.records.days.app_open = run(3);
    f.counts.highlights = 10;
    await f.inbox.refreshCounts();
    await settle();
    assert.equal(f.inbox.hasUnseen, false);
    assert.equal(f.seen.isBaselined, true);
    for (const key of ['streak_app_open_3', 'milestone_highlight_10', 'tracking_started']) {
        assert.ok(f.seen.seen.has(key), key);
    }
    assert.equal(f.inbox.owner, 'guest');
});

test('a badge earned after the baseline is unseen until marked', async () => {
    const f = fixture();
    f.progress.records.days.app_open = run(3);
    await settle();

    f.progress.records.days.app_open = run(7);
    await settle();
    assert.deepEqual(f.keys(), ['streak_app_open_7']);
    assert.equal(f.inbox.hasUnseen, true);

    f.inbox.markSeen(f.inbox.unseen, f.inbox.owner);
    await settle();
    assert.equal(f.inbox.hasUnseen, false);
});

test("an already-tracking account celebrates account badges but not this device's Milestones", async () => {
    const server = fakeServer();
    server.accounts.set('Bearer t1', { tracking_started: '2026-12-01T00:00:00Z' });
    const f = fixture({ signedIn: true, server });
    f.discoveries.earned = new Set(['strongs']);
    await f.setHighlights(10);
    assert.deepEqual(f.keys(), ['discover_strongs']);
    assert.ok(f.seen.seen.has('milestone_highlight_10'));
    assert.equal(f.inbox.owner, 'user_1');
});

test('no dot until the first seen pull succeeds', async () => {
    const server = fakeServer();
    server.offline = true;
    const f = fixture({ signedIn: true, server });
    f.progress.records.days.app_open = run(3);
    await settle();
    assert.equal(f.inbox.hasUnseen, false);
    assert.equal(f.seen.isBaselined, false);

    server.offline = false;
    await f.seen.sync();
    await settle();
    assert.equal(f.seen.isBaselined, true);
    assert.equal(f.inbox.hasUnseen, false);
    assert.ok(f.seen.seen.has('streak_app_open_3'));
});

test('a guest waits for its legacy history before the baseline', async () => {
    const f = fixture();
    f.progress.loaded = false;
    await settle();
    assert.equal(f.seen.isBaselined, false);

    f.progress.records.days.prayer = run(3);
    f.progress.loaded = true;
    await settle();
    assert.equal(f.seen.isBaselined, true);
    assert.ok(f.seen.seen.has('streak_prayer_3'));
});

test('a failed counts load delays the baseline', async () => {
    const f = fixture();
    f.counts.error = new Error('SQLITE_BUSY');
    await f.inbox.refreshCounts();
    await settle();
    assert.equal(f.seen.isBaselined, false);

    f.counts.error = null;
    await f.inbox.refreshCounts();
    await settle();
    assert.equal(f.seen.isBaselined, true);
});

test('a signed-in desktop account waits for its cloud download and recounts after it', async () => {
    const f = fixture({ signedIn: true, cloud: false });
    await f.setHighlights(10);
    assert.equal(f.seen.isBaselined, false);

    // The download lands 50 highlights; auth reports it before the recount, which takes a while.
    f.counts.highlights = 50;
    const recount = f.counts.hold = hold();
    f.pulledCloud();
    await settle();
    assert.equal(f.seen.isBaselined, false);

    f.counts.hold = null;
    recount.release();
    await settle();
    assert.equal(f.seen.isBaselined, true);
    assert.ok(f.seen.seen.has('milestone_highlight_50'));
    assert.equal(f.inbox.hasUnseen, false);
});

test('a recount that fails after the download keeps the baseline waiting', async () => {
    const f = fixture({ signedIn: true, cloud: false });
    await f.setHighlights(10);
    f.counts.highlights = 50;
    f.counts.error = new Error('SQLITE_BUSY');
    f.pulledCloud();
    await settle();
    assert.equal(f.seen.isBaselined, false);

    f.counts.error = null;
    await f.inbox.refreshCounts();
    await settle();
    assert.equal(f.seen.isBaselined, true);
    assert.ok(f.seen.seen.has('milestone_highlight_50'));
});

test('on the web a signed-in account does not wait for a download', async () => {
    const f = fixture({ signedIn: true, electron: false, cloud: false });
    await settle();
    assert.equal(f.seen.isBaselined, true);
});

test('switching account mid-baseline writes nothing to the new account', async () => {
    const f = fixture();
    f.progress.records.days.app_open = run(3);
    f.counts.hold = hold();
    const loading = f.inbox.refreshCounts();
    await settle();

    // Counts for the guest are still loading when account 2 signs in, before its pulls.
    f.signIn(2);
    const held = f.counts.hold;
    f.counts.hold = null;
    held.release();
    await loading;
    await settle();

    assert.equal(f.inbox.owner, 'user_2');
    assert.equal(f.inbox.hasUnseen, false);
    assert.equal(f.seen.isBaselined, false);
    assert.deepEqual([...f.seen.seen], []);
    assert.deepEqual(f.server.posted, []);
    assert.equal(f.saved.get('achievements_seen_baseline_v1_guest'), undefined);
});

test('a Milestone lost and earned again does not return', async () => {
    const f = fixture();
    await f.setHighlights(10);

    await f.setHighlights(50);
    assert.deepEqual(f.keys(), ['milestone_highlight_50']);
    f.inbox.markSeen(f.inbox.unseen, f.inbox.owner);

    await f.setHighlights(9);
    await f.setHighlights(50);
    assert.equal(f.inbox.hasUnseen, false);
});

test('the newest counts load wins over a slower older one', async () => {
    const f = fixture();
    await f.setHighlights(10);

    f.counts.highlights = 50;
    f.counts.hold = hold();
    const slow = f.counts.hold;
    const older = f.inbox.refreshCounts();
    f.counts.hold = null;
    await f.setHighlights(100);
    slow.release();
    await older;
    await settle();
    assert.deepEqual(f.keys(), ['milestone_highlight_50', 'milestone_highlight_100']);
});
