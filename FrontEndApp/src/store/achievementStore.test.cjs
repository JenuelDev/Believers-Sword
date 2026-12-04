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

/** A promise a test releases by hand: holds a request open mid-sync. */
function hold() {
    let release;
    const promise = new Promise((resolve) => { release = resolve; });
    return { promise, release };
}

/** A fake `/api/achievements` keeping badges per bearer token, like the real one (first time kept). */
function fakeServer() {
    const server = {
        accounts: new Map(),
        posted: [],
        downloads: 0,
        offline: false,
        holdDownloads: null,
        account(config) {
            const token = config.headers.Authorization;
            if (!server.accounts.has(token)) server.accounts.set(token, {});
            return server.accounts.get(token);
        },
        async post(_url, body, config) {
            if (server.offline) throw new Error('Network Error');
            const account = server.account(config);
            for (const { key, earned_at } of body.achievements) {
                server.posted.push(key);
                if (!(key in account)) account[key] = earned_at;
            }
            return { data: { status: 'success' } };
        },
        async get(_url, config) {
            if (server.offline) throw new Error('Network Error');
            server.downloads++;
            await server.holdDownloads?.promise;
            const achievements = Object.entries(server.account(config)).map(([key, earned_at]) => ({ key, earned_at }));
            return { data: { achievements } };
        },
    };
    return server;
}

/** The real store over a fake localStorage, auth store and axios. Pass `saved` to keep storage across a restart. */
function fixture({ token = null, user = null, saved = new Map(), server = fakeServer() } = {}) {
    const storage = {
        full: false,
        getItem: (key) => saved.get(key) ?? null,
        setItem(key, value) {
            if (storage.full) throw new Error('QuotaExceededError');
            saved.set(key, String(value));
        },
        removeItem: (key) => saved.delete(key),
    };
    global.localStorage = storage;
    global.document = { visibilityState: 'visible' };
    const auth = vue.reactive({ token, user, isSyncEntitled: false });
    const records = load('achievementRecords.ts', {});
    const { useAchievementStore } = load('achievementStore.ts', {
        axios: { post: (...args) => server.post(...args), get: (...args) => server.get(...args) },
        // Like Pinia: the setup's refs are unwrapped on the store object.
        pinia: { defineStore: (_id, setup) => () => vue.reactive(setup()) },
        vue,
        './authStore': { useAuthStore: () => auth },
        './achievementRecords': records,
    });
    const store = useAchievementStore();
    store.start();
    const signIn = (id) => Object.assign(auth, { token: `t${id}`, user: { id } });
    const signOut = () => Object.assign(auth, { token: null, user: null });
    return {
        store, storage, server, auth, saved, signIn, signOut,
        stored: (owner) => JSON.parse(saved.get(`achievements_v1_${owner}`) ?? 'null'),
    };
}

test('a storage failure never breaks the feature that records a badge', async () => {
    const f = fixture();
    await settle();
    f.storage.full = true;
    assert.doesNotThrow(() => f.store.record('copy_verse'));
});

test('a 200 that is not the API keeps badges pending until it is', async () => {
    const f = fixture({ token: 't1', user: { id: 1 } });
    const { post, get } = f.server;
    f.server.post = async () => ({ data: '<html>Sign in to Wi-Fi</html>' });
    f.server.get = async () => ({ data: '<html>Sign in to Wi-Fi</html>' });
    await settle();
    f.store.record('strongs');
    await settle();
    assert.ok(f.stored('user_1').pending.strongs);
    assert.equal(f.store.syncUnavailable, true);

    Object.assign(f.server, { post, get });
    await f.store.sync();
    await settle();
    assert.deepEqual(f.stored('user_1').pending, {});
    assert.ok('strongs' in f.server.accounts.get('Bearer t1'));
    assert.equal(f.store.syncUnavailable, false);
});

test('reconnecting uploads the badges earned offline; the timer stays quiet when nothing waits', async () => {
    const f = fixture({ token: 't1', user: { id: 1 } });
    f.server.offline = true;
    await settle();
    f.store.record('strongs');
    await settle();
    assert.ok(f.stored('user_1').pending.strongs);
    assert.equal(f.store.syncUnavailable, true);

    f.server.offline = false;
    f.store.retry();
    await settle();
    assert.ok('strongs' in f.server.accounts.get('Bearer t1'));
    assert.deepEqual(f.stored('user_1').pending, {});
    assert.equal(f.store.syncUnavailable, false);

    const downloads = f.server.downloads;
    f.store.retry();
    await settle();
    assert.equal(f.server.downloads, downloads);
});

test('badges waiting to upload survive an app restart', async () => {
    const before = fixture({ token: 't1', user: { id: 1 } });
    before.server.offline = true;
    await settle();
    before.store.record('strongs');
    await settle();

    const after = fixture({ token: 't1', user: { id: 1 }, saved: before.saved });
    assert.ok(after.store.earned.has('strongs'));
    await settle();
    assert.deepEqual(after.server.posted, ['strongs']);
    assert.deepEqual(after.stored('user_1').pending, {});
});

test('a badge earned while a sync is running goes up in that sync', async () => {
    const f = fixture({ token: 't1', user: { id: 1 } });
    f.server.holdDownloads = hold();
    await settle();
    f.store.record('strongs');
    await settle();
    assert.deepEqual(f.server.posted, []);

    f.server.holdDownloads.release();
    await settle();
    assert.deepEqual(f.server.posted, ['strongs']);
    assert.deepEqual(f.stored('user_1').pending, {});
});

test('switching accounts mid-sync never mixes their badges', async () => {
    const f = fixture({ token: 't1', user: { id: 1 } });
    f.server.accounts.set('Bearer t1', { help: '2026-12-01T00:00:00Z' });
    f.server.holdDownloads = hold();
    await settle();

    f.signIn(2);
    f.server.holdDownloads.release();
    await settle();
    assert.deepEqual([...f.store.earned], []);
    assert.equal(JSON.stringify(f.stored('user_2') ?? {}).includes('help'), false);

    f.signIn(1);
    await settle();
    assert.deepEqual([...f.store.earned], ['help']);
});

test('guest badges move to the first account that signs in, then the guest record is cleared', async () => {
    const f = fixture();
    await settle();
    f.store.record('strongs');
    await settle();
    assert.equal(f.store.isGuest, true);
    assert.deepEqual(f.server.posted, []);

    f.signIn(1);
    await settle();
    assert.deepEqual(f.server.posted, ['strongs']);
    assert.ok(f.store.earned.has('strongs'));
    assert.equal(f.stored('guest'), null);

    f.signOut();
    await settle();
    assert.deepEqual([...f.store.earned], []);
    f.signIn(2);
    await settle();
    assert.deepEqual([...f.store.earned], []);
});

test('the earliest earned time wins across devices', async () => {
    const f = fixture({ token: 't1', user: { id: 1 } });
    f.server.accounts.set('Bearer t1', { strongs: '2026-12-01T00:00:00Z', help: '2999-01-01T00:00:00Z' });
    f.server.offline = true;
    await settle();
    f.store.record('strongs');
    f.store.record('help');
    await settle();

    f.server.offline = false;
    await f.store.sync();
    await settle();
    const { earned, pending } = f.stored('user_1');
    assert.equal(earned.strongs, '2026-12-01T00:00:00Z');
    assert.notEqual(earned.help, '2999-01-01T00:00:00Z');
    assert.deepEqual(pending, {});
});

test("another tab's badge shows here without a reload", async () => {
    const f = fixture({ token: 't1', user: { id: 1 } });
    await settle();
    assert.deepEqual([...f.store.earned], []);

    const key = 'achievements_v1_user_1';
    f.saved.set(key, JSON.stringify({ earned: { strongs: '2026-12-04T00:00:00Z' }, pending: {} }));
    f.store.refreshStorage({ key: 'achievements_v1_guest' });
    assert.deepEqual([...f.store.earned], []);
    f.store.refreshStorage({ key });
    assert.deepEqual([...f.store.earned], ['strongs']);
});

test('a Sync subscriber earns always-in-sync once', async () => {
    const f = fixture({ token: 't1', user: { id: 1 } });
    f.auth.isSyncEntitled = true;
    await settle();
    assert.ok(f.store.earned.has('sync_subscriber'));

    f.auth.isSyncEntitled = false;
    await settle();
    f.auth.isSyncEntitled = true;
    await settle();
    assert.equal(f.server.posted.filter((key) => key === 'sync_subscriber').length, 1);
});

test('pulled turns true after a successful pull and resets on account change', async () => {
    const f = fixture({ token: 't1', user: { id: 1 } });
    f.server.offline = true;
    await settle();
    assert.equal(f.store.pulled, false);

    f.server.offline = false;
    await f.store.sync();
    await settle();
    assert.equal(f.store.pulled, true);

    f.server.holdDownloads = hold();
    f.signIn(2);
    // False at once, before the account change has been handled.
    assert.equal(f.store.pulled, false);
    f.server.holdDownloads.release();
    await settle();
    assert.equal(f.store.pulled, true);
});
