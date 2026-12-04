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

/** The real store over a fake localStorage, auth, axios and (for a guest) the legacy day reads. */
function fixture({ token = null, user = null, legacy = null } = {}) {
    const saved = new Map();
    global.localStorage = {
        getItem: (key) => saved.get(key) ?? null,
        setItem: (key, value) => saved.set(key, String(value)),
        removeItem: (key) => saved.delete(key),
    };
    global.document = { visibilityState: 'visible' };
    global.window = {
        isElectron: true,
        browserWindow: { getPrayerDays: () => legacy ?? Promise.resolve([]), getDevotionDays: async () => [] },
    };
    const server = { offline: false, hold: null };
    const empty = { days: { app_open: [], prayer: [], devotion: [] }, prayer_seconds: {} };
    const axios = {
        post: async () => {
            if (server.offline) throw new Error('Network Error');
            return { data: {} };
        },
        get: async () => {
            if (server.hold) await server.hold;
            if (server.offline) throw new Error('Network Error');
            return { data: empty };
        },
    };
    const auth = vue.reactive({ token, user });
    const { useStreakProgressStore } = load('streakProgressStore.ts', {
        axios,
        pinia: { defineStore: (_id, setup) => () => vue.reactive(setup()) },
        vue,
        './authStore': { useAuthStore: () => auth },
        '../util/streakCalendar': load('../util/streakCalendar.ts', {}),
    });
    const store = useStreakProgressStore();
    store.start();
    return { store, server, signIn: (id) => Object.assign(auth, { token: `t${id}`, user: { id } }) };
}

test('pulled turns true after a successful pull and is false at once for another account', async () => {
    const f = fixture({ token: 't1', user: { id: 1 } });
    f.server.offline = true;
    await settle();
    assert.equal(f.store.pulled, false);

    f.server.offline = false;
    await f.store.sync();
    assert.equal(f.store.pulled, true);

    f.signIn(2);
    assert.equal(f.store.pulled, false);
    await settle();
    assert.equal(f.store.pulled, true);
});

test('a guest is loaded only once its legacy prayer and devotion days are in', async () => {
    let finish;
    const legacy = new Promise((resolve) => { finish = resolve; });
    const f = fixture({ legacy });
    await settle();
    assert.equal(f.store.isReady, true);
    assert.equal(f.store.loaded, false);

    finish([{ day: '2026-12-01', duration: 60 }]);
    await settle();
    assert.equal(f.store.loaded, true);
    assert.equal(f.store.records.days.prayer['2026-12-01'], 60);
});

test('a signed-in owner is loaded at once', async () => {
    const f = fixture({ token: 't1', user: { id: 1 } });
    await settle();
    assert.equal(f.store.loaded, true);
});

test('a sync called while one runs waits for that sync', async () => {
    const f = fixture({ token: 't1', user: { id: 1 } });
    await settle();
    let release;
    f.server.hold = new Promise((resolve) => { release = resolve; });
    const first = f.store.sync();
    let waited = false;
    const second = f.store.sync().then(() => { waited = true; });
    await settle();
    assert.equal(waited, false, 'returned before the running sync');

    release();
    await Promise.all([first, second]);
    assert.equal(waited, true);
    assert.equal(f.store.pulled, true);
});
