const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

/** hallOfFameApi.ts with a fake axios that records requests and answers with [reply]. */
function load(reply) {
    const requests = [];
    const axios = {
        get: async (url, config) => { requests.push({ method: 'get', url, config }); return reply(); },
        put: async (url, body, config) => { requests.push({ method: 'put', url, body, config }); return reply(); },
    };
    const source = fs.readFileSync(path.join(__dirname, 'hallOfFameApi.ts'), 'utf8')
        .replace('import.meta.env.VITE_API_BASE_URL', "'https://api.test'");
    const code = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText;
    const module = { exports: {} };
    new Function('require', 'module', 'exports', code)((name) => {
        if (name !== 'axios') throw new Error(`unexpected import ${name}`);
        return { __esModule: true, default: axios };
    }, module, module.exports);
    return { api: module.exports, requests };
}

const board = {
    updated_at: '2026-12-10T12:00:00Z', total_ranked: 2340,
    entries: [{ rank: 1, name: 'Maria C.', hidden: false, profile_picture: 'default:image3', current: 12, best: 30 }],
};

test('fetches the public board without a token', async () => {
    const { api, requests } = load(() => ({ data: board }));
    const result = await api.fetchBoard();
    assert.equal(requests[0].url, 'https://api.test/api/hall-of-fame');
    assert.equal(requests[0].config.headers?.Authorization, undefined);
    assert.equal(result.total_ranked, 2340);
    assert.equal(result.entries[0].name, 'Maria C.');
});

test('fetches me with the bearer token', async () => {
    const me = { rank: null, current: 0, best: 6, hidden: true, total_ranked: 40 };
    const { api, requests } = load(() => ({ data: me }));
    assert.deepEqual(await api.fetchMe('t1'), me);
    assert.equal(requests[0].url, 'https://api.test/api/hall-of-fame/me');
    assert.equal(requests[0].config.headers.Authorization, 'Bearer t1');
});

test('puts Hide my name', async () => {
    const { api, requests } = load(() => ({ data: { status: 'success', hidden: true } }));
    await api.setHidden('t1', true);
    assert.equal(requests[0].method, 'put');
    assert.equal(requests[0].url, 'https://api.test/api/hall-of-fame/visibility');
    assert.deepEqual(requests[0].body, { hidden: true });
    assert.equal(requests[0].config.headers.Authorization, 'Bearer t1');
});

test('rejects a captive portal page', async () => {
    const { api } = load(() => ({ data: '<html>Sign in to Wi-Fi</html>' }));
    await assert.rejects(api.fetchBoard());
    await assert.rejects(api.fetchMe('t1'));
});

test('rejects a failed save', async () => {
    const { api } = load(() => ({ data: '<html></html>' }));
    await assert.rejects(api.setHidden('t1', false));
});
