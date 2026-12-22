import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    calibrateYear,
    createPlanSession,
    isNewDay,
    needsRefresh,
    syncAccount,
    useStandardYear,
    type DevotionalPlan,
    type PlanSyncDeps,
} from './plan.ts';

const reading = (id: number, day: number) => ({
    id,
    day_number: day,
    title: `Reading ${id}`,
    pause: '',
    listen: '',
    think: '',
    pray: '',
    go_action: '',
    verses: [],
});

const apiPlan = (ids: number[]) => ({
    meta: { language_code: 'en', start_date: '2027-01-01', answers: { life_stages: ['parent'] }, matched_days: 1 },
    devotionals: ids.map((id, index) => reading(id, index + 1)),
});

const guestPlan = (ids: number[]): DevotionalPlan => ({
    languageCode: 'en',
    startDate: '2027-01-01',
    answers: { life_stages: ['parent'] },
    readings: ids.map((id, index) => reading(id, index + 1)),
    matchedDays: 1,
    owner: 'guest',
});

const request = {
    languageCode: 'en',
    startDate: '2027-01-01',
    lifeStages: ['parent'],
    faithStage: null,
    goals: [],
    categories: [],
    topics: [],
    includeDeuterocanonical: false,
};

class Status extends Error {
    status: number | null;
    constructor(status: number | null) {
        super(`HTTP ${status}`);
        this.status = status;
    }
}

function fakes(
    server: {
        plan?: ReturnType<typeof apiPlan> | null;
        offline?: boolean;
        refuseUploads?: boolean;
        /** The download leaves the answers out of its meta, as an older backend's did. */
        downloadWithoutAnswers?: boolean;
        /** Every GET and PUT waits for this. */
        hold?: Promise<void>;
    } = {},
) {
    const saved: (DevotionalPlan | null)[] = [];
    const puts: { entryIds?: number[]; request: unknown }[] = [];
    let deletes = 0;
    let fetches = 0;
    const deps: PlanSyncDeps = {
        api: {
            fetchPlan: async () => {
                fetches++;
                await server.hold;
                if (server.offline) throw new Status(null);
                return server.plan ?? null;
            },
            savePlan: async (_token, request, entryIds) => {
                await server.hold;
                if (server.offline) throw new Status(null);
                puts.push({ entryIds, request });
                if (entryIds && server.refuseUploads) throw new Status(422);
                server.plan = apiPlan(entryIds ?? [2000, 2001]);
                return server.plan;
            },
            deletePlan: async () => {
                if (server.offline) throw new Status(null);
                deletes++;
                server.plan = null;
            },
            downloadYear: async () => {
                if (server.offline) throw new Status(null);
                const year = apiPlan([1000, 1001]);
                if (server.downloadWithoutAnswers) delete (year.meta as { answers?: unknown }).answers;
                return year;
            },
        },
        storage: {
            save: async (plan) => {
                saved.push(plan);
            },
            clear: async () => {
                saved.push(null);
            },
        },
    };
    return { deps, saved, puts, deletes: () => deletes, fetches: () => fetches };
}

test('signing in uploads the guest year when the account has none', async () => {
    const { deps, puts } = fakes({ plan: null });

    const plan = await syncAccount(guestPlan([11, 12, 13]), 'user_1', 'token', deps);

    assert.deepEqual(puts[0].entryIds, [11, 12, 13]);
    assert.deepEqual(plan?.readings.map((r) => r.id), [11, 12, 13]);
    assert.equal(plan?.owner, 'user_1');
});

test('a refused upload asks the server to build the year instead', async () => {
    const { deps, puts } = fakes({ plan: null, refuseUploads: true });

    const plan = await syncAccount(guestPlan([11, 12, 13]), 'user_1', 'token', deps);

    assert.equal(puts.length, 2);
    assert.equal(puts[1].entryIds, undefined);
    assert.equal(plan?.readings[0].id, 2000);
});

test("signing in replaces the guest year with the account's", async () => {
    const { deps, puts, saved } = fakes({ plan: apiPlan([7, 8, 9]) });

    const plan = await syncAccount(guestPlan([11]), 'user_1', 'token', deps);

    assert.equal(puts.length, 0);
    assert.deepEqual(plan?.readings.map((r) => r.id), [7, 8, 9]);
    assert.equal(saved.at(-1)?.owner, 'user_1');
});

test("another account's year is dropped before reading this one's", async () => {
    const { deps, saved } = fakes({ plan: null });
    const theirs = { ...guestPlan([5]), owner: 'user_2' };

    const plan = await syncAccount(theirs, 'user_1', 'token', deps);

    assert.equal(plan, null);
    assert.equal(saved[0], null);
});

test('an offline refresh keeps the year', async () => {
    const { deps } = fakes({ offline: true });
    const mine = { ...guestPlan([5]), owner: 'user_1' };

    assert.equal(await syncAccount(mine, 'user_1', 'token', deps), mine);
});

test('a reset on another device returns to standard', async () => {
    const { deps, saved } = fakes({ plan: null });
    const mine = { ...guestPlan([5]), owner: 'user_1' };

    assert.equal(await syncAccount(mine, 'user_1', 'token', deps), null);
    assert.equal(saved.at(-1), null);
});

test('a guest calibrates with the download, an account with the plan', async () => {
    const guest = fakes();
    const year = await calibrateYear(request, null, 'guest', guest.deps);
    assert.equal(year.owner, 'guest');
    assert.equal(year.readings[0].id, 1000);

    const account = fakes();
    const stored = await calibrateYear(request, 'token', 'user_1', account.deps);
    assert.equal(stored.owner, 'user_1');
    assert.equal(account.puts.length, 1);
    assert.equal(account.saved.at(-1), stored);
});

test('a failed calibration throws and saves nothing', async () => {
    const { deps, saved } = fakes({ offline: true });

    await assert.rejects(calibrateYear(request, 'token', 'user_1', deps));
    assert.equal(saved.length, 0);
});

test('using the standard devotionals deletes the account year first', async () => {
    const online = fakes({ plan: apiPlan([7]) });
    await useStandardYear('token', online.deps);
    assert.equal(online.deletes(), 1);
    assert.equal(online.saved.at(-1), null);

    const offline = fakes({ offline: true });
    await assert.rejects(useStandardYear('token', offline.deps));
    assert.equal(offline.saved.length, 0);
});

test('a refresh waits until the year is older than the age asked for', () => {
    const hour = 3_600_000;
    assert.equal(needsRefresh(null, 0, hour), true);
    assert.equal(needsRefresh(0, hour - 1, hour), false);
    assert.equal(needsRefresh(0, hour, hour), true);
    assert.equal(needsRefresh(0, 1, 0), true);
});

test('a guest year keeps the answers it was built from when the download leaves them out', async () => {
    const { deps } = fakes({ downloadWithoutAnswers: true });

    const year = await calibrateYear(
        { ...request, faithStage: 'growing', includeDeuterocanonical: true },
        null,
        'guest',
        deps,
    );

    assert.deepEqual(year.answers.life_stages, ['parent']);
    assert.equal(year.answers.faith_stage, 'growing');
    assert.equal(year.answers.include_deuterocanonical, true);
});

test('a new day once the local date moves on', () => {
    assert.equal(isNewDay('2027-01-01', new Date(2027, 0, 1, 23, 59)), false);
    assert.equal(isNewDay('2027-01-01', new Date(2027, 0, 2, 0, 1)), true);
});

// ---------- The session ----------

function session(f: ReturnType<typeof fakes>, auth: { token: string | null; owner: string | null }) {
    let shown: DevotionalPlan | null = null;
    let clock = 0;
    const year = createPlanSession({
        ...f.deps,
        session: () => auth,
        load: async () => null,
        now: () => clock,
        changed: (plan) => {
            shown = plan;
        },
    });
    return { year, shown: () => shown, tick: (ms: number) => (clock += ms) };
}

test('signing out while a calibration is saving leaves no account year', async () => {
    let release!: () => void;
    const f = fakes({ plan: null });
    const auth = { token: 'token' as string | null, owner: 'user_1' as string | null };
    const s = session(f, auth);
    await s.year.start();
    await s.year.idle();

    f.deps.api.savePlan = ((original) => async (...args: Parameters<typeof original>) => {
        await new Promise<void>((resolve) => (release = resolve));
        return original(...args);
    })(f.deps.api.savePlan);
    const calibrating = s.year.calibrate(request);
    await new Promise((resolve) => setTimeout(resolve, 0));
    auth.token = null;
    auth.owner = 'guest';
    s.year.sessionChanged();
    release();
    await calibrating.catch(() => null);
    await s.year.idle();

    assert.equal(s.shown(), null);
    assert.equal(s.year.plan, null);
    assert.equal(f.saved.filter(Boolean).length, 0);
});

test('a calibration waits for the signed-in account to load', async () => {
    const f = fakes();
    const s = session(f, { token: 'token', owner: null });
    await s.year.start();

    await assert.rejects(s.year.calibrate(request));

    assert.equal(f.puts.length, 0);
    assert.equal(s.shown(), null);
});

test('opening the page waits for the sign-in sync instead of fetching twice', async () => {
    let release!: () => void;
    const f = fakes({ plan: apiPlan([7, 8, 9]), hold: new Promise<void>((resolve) => (release = resolve)) });
    const s = session(f, { token: 'token', owner: 'user_1' });

    const opened = s.year.refresh(60_000);
    await new Promise((resolve) => setTimeout(resolve, 0));
    release();
    await opened;

    assert.deepEqual(s.shown()?.readings.map((r) => r.id), [7, 8, 9]);
    assert.equal(f.fetches(), 1);

    s.tick(61_000);
    await s.year.refresh(60_000);
    assert.equal(f.fetches(), 2);
});
