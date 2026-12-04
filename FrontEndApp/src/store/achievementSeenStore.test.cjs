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
    new Function('require', 'module', 'exports', code)((name) => dependencies[name], module, module.exports);
    return module.exports;
}

const settle = async () => {
    for (let i = 0; i < 6; i++) await new Promise((resolve) => setImmediate(resolve));
};

function hold() {
    let release;
    const promise = new Promise((resolve) => { release = resolve; });
    return { promise, release };
}

/** A fake `/api/achievements/seen` keeping keys per bearer token (first time kept). */
function fakeServer() {
    const server = {
        accounts: new Map(),
        posted: [],
        offline: false,
        portal: false,
        holdDownloads: null,
        account(config) {
            const token = config.headers.Authorization;
            if (!server.accounts.has(token)) server.accounts.set(token, {});
            return server.accounts.get(token);
        },
        async post(url, body, config) {
            if (server.offline) throw new Error('Network Error');
            if (server.portal) return { data: '<html>Sign in to Wi-Fi</html>' };
            assert.equal(url, 'https://api.test/api/achievements/seen');
            const account = server.account(config);
            for (const { key, seen_at } of body.seen) {
                server.posted.push(key);
                if (!(key in account)) account[key] = seen_at;
            }
            return { data: { status: 'success' } };
        },
        async get(url, config) {
            if (server.offline) throw new Error('Network Error');
            if (server.portal) return { data: '<html>Sign in to Wi-Fi</html>' };
            assert.equal(url, 'https://api.test/api/achievements/seen');
            await server.holdDownloads?.promise;
            const seen = Object.entries(server.account(config)).map(([key, seen_at]) => ({ key, seen_at }));
            return { data: { seen } };
        },
    };
    return server;
}

/** The real store over a fake localStorage, auth store and axios. */
function fixture({ token = null, user = null, saved = new Map(), server = fakeServer() } = {}) {
    global.localStorage = {
        getItem: (key) => saved.get(key) ?? null,
        setItem: (key, value) => saved.set(key, String(value)),
        removeItem: (key) => saved.delete(key),
    };
    global.document = { visibilityState: 'visible' };
    const auth = vue.reactive({ token, user });
    const { useAchievementSeenStore } = load('achievementSeenStore.ts', {
        axios: { post: (...args) => server.post(...args), get: (...args) => server.get(...args) },
        pinia: { defineStore: (_id, setup) => () => vue.reactive(setup()) },
        vue,
        './authStore': { useAuthStore: () => auth },
        './achievementRecords': load('achievementRecords.ts', {}),
    });
    const store = useAchievementSeenStore();
    store.start();
    return {
        store, server, saved,
        signIn: (id) => Object.assign(auth, { token: `t${id}`, user: { id } }),
        signOut: () => Object.assign(auth, { token: null, user: null }),
        stored: (owner) => JSON.parse(saved.get(`achievements_seen_v1_${owner}`) ?? 'null'),
    };
}

test('marking seen offline keeps it and leaves it pending', async () => {
    const f = fixture({ token: 't1', user: { id: 1 } });
    f.server.offline = true;
    await settle();
    f.store.markSeen(['streak_app_open_3'], 'user_1');
    await settle();
    assert.deepEqual([...f.store.seen], ['streak_app_open_3']);
    assert.ok(f.stored('user_1').pending.streak_app_open_3);
    assert.equal(f.store.syncUnavailable, true);
    assert.equal(f.store.pulled, false);
});

test("reconnecting uploads seen keys and merges the account's", async () => {
    const server = fakeServer();
    server.accounts.set('Bearer t1', { discover_help: '2026-12-01T00:00:00Z' });
    server.offline = true;
    const f = fixture({ token: 't1', user: { id: 1 }, server });
    await settle();
    f.store.markSeen(['streak_app_open_3'], 'user_1');
    await settle();

    f.server.offline = false;
    f.store.retry();
    await settle();
    assert.deepEqual(new Set(f.store.seen), new Set(['streak_app_open_3', 'discover_help']));
    assert.ok('streak_app_open_3' in f.server.accounts.get('Bearer t1'));
    assert.deepEqual(f.stored('user_1').pending, {});
    assert.equal(f.store.pulled, true);
});

test('a 200 that is not the API keeps keys pending until it is', async () => {
    const f = fixture({ token: 't1', user: { id: 1 } });
    f.server.portal = true;
    await settle();
    f.store.markSeen(['discover_strongs'], 'user_1');
    await settle();
    assert.ok(f.stored('user_1').pending.discover_strongs);
    assert.equal(f.store.pulled, false);

    f.server.portal = false;
    await f.store.sync();
    await settle();
    assert.deepEqual(f.stored('user_1').pending, {});
    assert.equal(f.store.pulled, true);
});

test('marking seen for an owner that is no longer current writes nothing', async () => {
    const f = fixture({ token: 't1', user: { id: 1 } });
    await settle();
    f.signIn(2);
    f.store.markSeen(['discover_strongs'], 'user_1');
    f.store.completeBaseline(['discover_strongs'], 'user_1');
    await settle();
    assert.deepEqual([...f.store.seen], []);
    assert.deepEqual(f.stored('user_2')?.earned ?? {}, {});
    assert.deepEqual(f.stored('user_1')?.earned ?? {}, {});
    assert.equal(f.saved.get('achievements_seen_baseline_v1_user_2'), undefined);
    assert.deepEqual(f.server.posted, []);
});

test('switching accounts mid-sync never mixes seen lists', async () => {
    const server = fakeServer();
    server.accounts.set('Bearer t1', { discover_help: '2026-12-01T00:00:00Z' });
    server.holdDownloads = hold();
    const f = fixture({ token: 't1', user: { id: 1 }, server });
    await settle();

    f.signIn(2);
    f.server.holdDownloads.release();
    await settle();
    assert.deepEqual([...f.store.seen], []);

    f.signIn(1);
    await settle();
    assert.deepEqual([...f.store.seen], ['discover_help']);
});

test('guest seen keys move to the first account but tracking_started does not', async () => {
    const f = fixture();
    await settle();
    f.store.completeBaseline(['streak_app_open_3', 'tracking_started'], 'guest');
    await settle();
    assert.equal(f.store.isGuest, true);
    assert.equal(f.store.isBaselined, true);
    assert.deepEqual(f.server.posted, []);

    f.signIn(1);
    await settle();
    assert.deepEqual([...f.store.seen], ['streak_app_open_3']);
    assert.deepEqual(Object.keys(f.server.accounts.get('Bearer t1')), ['streak_app_open_3']);
    assert.equal(f.stored('guest'), null);
    assert.equal(f.saved.get('achievements_seen_baseline_v1_guest'), undefined);
    assert.equal(f.store.isBaselined, false);

    f.signOut();
    await settle();
    f.signIn(2);
    await settle();
    assert.deepEqual([...f.store.seen], []);
});

test('completeBaseline sets the baseline flag only for that owner', async () => {
    const f = fixture({ token: 't1', user: { id: 1 } });
    await settle();
    assert.equal(f.store.isBaselined, false);
    f.store.completeBaseline(['milestone_highlight_10', 'tracking_started'], 'user_1');
    assert.equal(f.store.isBaselined, true);
    assert.deepEqual(new Set(f.store.seen), new Set(['milestone_highlight_10', 'tracking_started']));

    f.signIn(2);
    assert.equal(f.store.isBaselined, false);
});

test('badly shaped saved data starts empty instead of throwing', async () => {
    const saved = new Map([['achievements_seen_v1_user_1', '{"earned":[1],"pending":{"a":2}}']]);
    const server = fakeServer();
    server.offline = true;
    const f = fixture({ token: 't1', user: { id: 1 }, saved, server });
    await settle();
    assert.deepEqual([...f.store.seen], []);
    f.store.markSeen(['discover_help'], 'user_1');
    assert.deepEqual([...f.store.seen], ['discover_help']);
});

test("another tab's seen keys and baseline show here without a reload", async () => {
    const f = fixture({ token: 't1', user: { id: 1 } });
    await settle();
    assert.deepEqual([...f.store.seen], []);
    assert.equal(f.store.isBaselined, false);
    f.saved.set('achievements_seen_v1_user_1', JSON.stringify({ earned: { discover_help: '2026-12-04T00:00:00Z' }, pending: {} }));
    f.saved.set('achievements_seen_baseline_v1_user_1', '1');
    f.store.refreshStorage({ key: 'achievements_seen_v1_guest' });
    assert.deepEqual([...f.store.seen], []);
    f.store.refreshStorage({ key: 'achievements_seen_baseline_v1_user_1' });
    assert.deepEqual([...f.store.seen], ['discover_help']);
    assert.equal(f.store.isBaselined, true);
});
