import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPlanApi, PlanApiError, type PlanHttp } from './planApi.ts';

type Call = { method: string; url: string; body?: unknown; headers: Record<string, string> };

function fakeHttp(reply: (call: Call) => { status: number; data: unknown }) {
    const calls: Call[] = [];
    const send = async (method: string, url: string, body: unknown, config: { headers: Record<string, string> }) => {
        const call = { method, url, body, headers: config.headers };
        calls.push(call);
        const { status, data } = reply(call);
        if (status < 200 || status >= 300) {
            throw Object.assign(new Error(`HTTP ${status}`), { response: { status, data } });
        }
        return { data };
    };
    const http: PlanHttp = {
        get: (url, config) => send('GET', url, undefined, config),
        delete: (url, config) => send('DELETE', url, undefined, config),
        post: (url, body, config) => send('POST', url, body, config),
        put: (url, body, config) => send('PUT', url, body, config),
    };
    return { http, calls };
}

const request = {
    languageCode: 'en',
    startDate: '2027-01-05',
    lifeStages: ['parent'],
    faithStage: 'growing',
    goals: [],
    categories: [],
    topics: ['grief'],
    includeDeuterocanonical: false,
};

test('fetchPlan maps no plan to null and sends the token', async () => {
    const { http, calls } = fakeHttp(() => ({ status: 200, data: { status: 'success', plan: null } }));
    const api = createPlanApi('https://api.test', http);

    assert.equal(await api.fetchPlan('secret'), null);
    assert.equal(calls[0].url, 'https://api.test/api/devotional/plan');
    assert.equal(calls[0].headers.Authorization, 'Bearer secret');
});

test('savePlan sends a PUT with the answers and the device year', async () => {
    const { http, calls } = fakeHttp(() => ({ status: 200, data: { status: 'success', plan: { meta: {}, devotionals: [] } } }));
    const api = createPlanApi('https://api.test', http);

    const plan = await api.savePlan('secret', request, [3, 1, 2]);

    assert.deepEqual(plan, { meta: {}, devotionals: [] });
    assert.equal(calls[0].method, 'PUT');
    assert.equal(calls[0].headers.Authorization, 'Bearer secret');
    assert.deepEqual(calls[0].body, {
        language_code: 'en',
        start_date: '2027-01-05',
        answers: {
            life_stages: ['parent'],
            faith_stage: 'growing',
            goals: [],
            categories: [],
            topics: ['grief'],
            include_deuterocanonical: false,
        },
        entry_ids: [3, 1, 2],
    });
});

test('a server error is a PlanApiError with its status', async () => {
    const { http } = fakeHttp(() => ({ status: 422, data: {} }));
    const api = createPlanApi('https://api.test', http);

    await assert.rejects(api.savePlan('secret', request, [1]), (error: unknown) => {
        assert.ok(error instanceof PlanApiError);
        assert.equal(error.status, 422);
        return true;
    });
});

test('an answer that is not the API is refused', async () => {
    const { http } = fakeHttp(() => ({ status: 200, data: '<html>portal</html>' }));
    const api = createPlanApi('https://api.test', http);

    await assert.rejects(api.fetchPlan('secret'), PlanApiError);
});

test('downloadYear posts the guest request for a full year', async () => {
    const { http, calls } = fakeHttp(() => ({ status: 200, data: { meta: {}, devotionals: [] } }));
    const api = createPlanApi('https://api.test', http);

    await api.downloadYear(request);

    assert.equal(calls[0].method, 'POST');
    assert.equal(calls[0].url, 'https://api.test/api/devotional/download');
    assert.equal(calls[0].headers.Authorization, undefined);
    assert.equal((calls[0].body as { days: number }).days, 365);
});

test('fetchOptions reads the vocabulary', async () => {
    const { http, calls } = fakeHttp(() => ({
        status: 200,
        data: { language_code: 'ko', published_count: 0, life_stages: ['parent'], faith_stages: [], goals: [], categories: [], topics: [] },
    }));
    const api = createPlanApi('https://api.test', http);

    const options = await api.fetchOptions('ko');

    assert.equal(calls[0].url, 'https://api.test/api/devotional/calibration-options?language_code=ko');
    assert.equal(options.publishedCount, 0);
    assert.deepEqual(options.lifeStages, ['parent']);
});

test('deletePlan sends a DELETE', async () => {
    const { http, calls } = fakeHttp(() => ({ status: 200, data: { status: 'success' } }));
    const api = createPlanApi('https://api.test', http);

    await api.deletePlan('secret');

    assert.equal(calls[0].method, 'DELETE');
    assert.equal(calls[0].headers.Authorization, 'Bearer secret');
});
