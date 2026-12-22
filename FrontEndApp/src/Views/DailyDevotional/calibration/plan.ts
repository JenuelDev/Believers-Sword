import type { CalibrationRequest, PlanApi } from './planApi';

// A reader's calibrated devotional year (mobile lib/models/devotional_plan.dart): the readings in order, starting on the
// reader's local `startDate` and looping after the last one.

export interface Answers {
    life_stages?: string[];
    faith_stage?: string;
    goals?: string[];
    categories?: string[];
    topics?: string[];
    include_deuterocanonical?: boolean;
}

export interface PlanReading {
    id: number;
    day_number: number;
    title: string;
    pause: string;
    listen: string;
    think: string;
    pray: string;
    go_action: string;
    verses: string[];
    personalized_match?: boolean;
}

export interface DevotionalPlan {
    languageCode: string;
    /** YYYY-MM-DD, the reader's local date of day 1. */
    startDate: string;
    answers: Answers;
    readings: PlanReading[];
    matchedDays: number;
    /** `user_<id>` for an account's year, `guest` for a device's. */
    owner: string | null;
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/** From GET/PUT /api/devotional/plan's `plan` or the guest download. */
export function planFromApi(plan: Record<string, unknown>, owner: string | null): DevotionalPlan {
    const meta = (plan.meta && typeof plan.meta === 'object' ? plan.meta : {}) as Record<string, unknown>;
    const rows = Array.isArray(plan.devotionals) ? (plan.devotionals as Record<string, unknown>[]) : [];
    const readings: PlanReading[] = rows.map((row, index) => ({
        id: Number(row.id),
        day_number: typeof row.day_number === 'number' ? row.day_number : index + 1,
        title: text(row.title),
        pause: text(row.pause),
        listen: text(row.listen),
        think: text(row.think),
        pray: text(row.pray),
        go_action: text(row.go_action),
        verses: Array.isArray(row.verses) ? row.verses.map(String) : [],
        personalized_match: row.personalized_match === true,
    }));
    return {
        languageCode: text(meta.language_code) || 'en',
        startDate: text(meta.start_date),
        answers: (meta.answers && typeof meta.answers === 'object' ? meta.answers : {}) as Answers,
        readings,
        matchedDays:
            typeof meta.matched_days === 'number'
                ? meta.matched_days
                : readings.filter((reading) => reading.personalized_match).length,
        owner,
    };
}

/** A local date as YYYY-MM-DD. */
export function localDate(date: Date): string {
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Whether the local date has moved on from `shown` (YYYY-MM-DD), so today's reading changed. */
export function isNewDay(shown: string, now: Date): boolean {
    return localDate(now) !== shown;
}

/**
 * The 0-based day of a `length`-day year that started on `startDate` (YYYY-MM-DD), for the local calendar day of
 * `today`. Day 1 again after the last day; day 1 before the start (a clock set back).
 */
export function planDayIndex(startDate: string, today: Date, length: number): number {
    if (length <= 0) return 0;
    const [year, month, day] = startDate.split('-').map(Number);
    if (!year || !month || !day) return 0;
    // Calendar days in UTC, so a daylight-saving change never shifts a day.
    const start = Date.UTC(year, month - 1, day);
    const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    const days = Math.round((now - start) / 86_400_000);
    if (days < 0) return 0;
    return days % length;
}

/** The request a plan was built from (to upload a guest year or rebuild it). */
export function requestFromPlan(plan: DevotionalPlan): CalibrationRequest {
    const list = (value: unknown) => (Array.isArray(value) ? value.map(String) : []);
    return {
        languageCode: plan.languageCode,
        startDate: plan.startDate,
        lifeStages: list(plan.answers.life_stages),
        faithStage: plan.answers.faith_stage ?? null,
        goals: list(plan.answers.goals),
        categories: list(plan.answers.categories),
        topics: list(plan.answers.topics),
        includeDeuterocanonical: plan.answers.include_deuterocanonical === true,
    };
}

// ---------- Keeping the year in step with the account (the store's rules, as on mobile) ----------

/** What the rules need: the API and where this device keeps its copy. */
export interface PlanSyncDeps {
    api: Pick<PlanApi, 'fetchPlan' | 'savePlan' | 'deletePlan' | 'downloadYear'>;
    storage: { save(plan: DevotionalPlan): Promise<void>; clear(): Promise<void> };
}

const status = (error: unknown): number | null =>
    typeof (error as { status?: unknown })?.status === 'number' ? (error as { status: number }).status : null;

/**
 * The signed-in reader's year after asking the server: the account's year when it has one; else the guest year on
 * this device, uploaded (rebuilt from its answers if the server refuses the ids); else none (reset elsewhere). A
 * failed request keeps what the device has. Another account's year is never kept.
 */
export async function syncAccount(
    current: DevotionalPlan | null,
    owner: string,
    token: string,
    deps: PlanSyncDeps,
): Promise<DevotionalPlan | null> {
    let plan = current;
    if (plan && plan.owner !== 'guest' && plan.owner !== owner) {
        await deps.storage.clear();
        plan = null;
    }
    try {
        const remote = await deps.api.fetchPlan(token);
        if (remote) return adopt(planFromApi(remote, owner), deps);
        if (plan?.owner === 'guest') {
            const request = requestFromPlan(plan);
            const ids = plan.readings.map((reading) => reading.id);
            let saved: Record<string, unknown>;
            try {
                saved = await deps.api.savePlan(token, request, ids);
            } catch (error) {
                if (status(error) !== 422) throw error;
                saved = await deps.api.savePlan(token, request);
            }
            return adopt(planFromApi(saved, owner), deps);
        }
        if (plan) await deps.storage.clear();
        return null;
    } catch {
        return plan;
    }
}

/**
 * Builds a year: the account's when signed in, else a guest year from the public download. Throws on failure, and
 * when `stillCurrent` says the session changed while it was being built. The year keeps the answers it was built
 * from even when the response leaves them out.
 */
export async function calibrateYear(
    request: CalibrationRequest,
    token: string | null,
    owner: string,
    deps: PlanSyncDeps,
    stillCurrent: () => boolean = () => true,
): Promise<DevotionalPlan> {
    const json = token ? await deps.api.savePlan(token, request) : await deps.api.downloadYear(request);
    if (!stillCurrent()) throw new Error('The session changed');
    const plan = planFromApi(json, token ? owner : 'guest');
    if (!plan.readings.length) throw new Error('An empty year');
    if (!Object.keys(plan.answers).length) plan.answers = answersOf(request);
    return adopt(plan, deps);
}

function answersOf(request: CalibrationRequest): Answers {
    return {
        life_stages: request.lifeStages,
        ...(request.faithStage ? { faith_stage: request.faithStage } : {}),
        goals: request.goals,
        categories: request.categories,
        topics: request.topics,
        include_deuterocanonical: request.includeDeuterocanonical,
    };
}

/** Back to the standard readings; the account's year goes first, so a failure changes nothing. */
export async function useStandardYear(token: string | null, deps: PlanSyncDeps): Promise<void> {
    if (token) await deps.api.deletePlan(token);
    await deps.storage.clear();
}

export const HOUR = 3_600_000;

/** When the year is older than `maxAge` milliseconds (0: always). */
export function needsRefresh(lastRefresh: number | null, now: number, maxAge: number): boolean {
    return lastRefresh === null || now - lastRefresh >= maxAge;
}

async function adopt(plan: DevotionalPlan, deps: PlanSyncDeps): Promise<DevotionalPlan> {
    await deps.storage.save(plan);
    return plan;
}

// ---------- The session: the year kept in step with sign-in and sign-out, one change at a time ----------

/** What the session needs besides the API and the device copy. */
export interface PlanSessionEnv extends PlanSyncDeps {
    /** The token, and whose year this session shows: `guest`, `user_<id>`, or null while the account loads. */
    session(): { token: string | null; owner: string | null };
    /** This device's copy, read once at start. */
    load(): Promise<DevotionalPlan | null>;
    now(): number;
    /** Called with every year shown (null: the standard readings). */
    changed(plan: DevotionalPlan | null): void;
}

/**
 * The reader's year and the rules that keep it right (mobile DevotionalCalibrationProvider): sign-in, sign-out,
 * refreshes, calibrating and going back to the standard readings all run in turn, so a year never lands on the
 * wrong session.
 */
export function createPlanSession(env: PlanSessionEnv) {
    let plan: DevotionalPlan | null = null;
    let owner: string | null = null;
    let loaded = false;
    let refreshedAt: number | null = null;
    let started: Promise<void> | null = null;
    let queue: Promise<void> = Promise.resolve();

    const show = (year: DevotionalPlan | null) => {
        plan = year;
        env.changed(year);
    };

    function inTurn<T>(work: () => Promise<T>): Promise<T> {
        const result = queue.then(work);
        queue = result.then(
            () => undefined,
            () => undefined,
        );
        return result;
    }

    function enqueue(work: () => Promise<void>) {
        inTurn(work).catch((reason) => console.warn('Devotional calibration:', reason));
    }

    async function sync(account: string) {
        const { token } = env.session();
        if (!token || account !== owner) return;
        const year = await syncAccount(plan, account, token, env);
        if (account !== owner) return;
        show(year);
        refreshedAt = env.now();
    }

    /** Call whenever the token or the signed-in user changes. */
    function sessionChanged() {
        if (!loaded) return;
        const next = env.session().owner;
        if (next === null || next === owner) return;
        const signedOut = owner !== null && owner !== 'guest' && next === 'guest';
        owner = next;
        refreshedAt = null;
        enqueue(async () => {
            if (next === 'guest') {
                if (signedOut || (plan && plan.owner !== 'guest')) {
                    await env.storage.clear();
                    show(null);
                }
                return;
            }
            await sync(next);
        });
    }

    /** Reads this device's year (it shows at once) and starts the first sync. Safe to call again. */
    function start(): Promise<void> {
        started ??= (async () => {
            show(await env.load().catch(() => null));
            loaded = true;
            sessionChanged();
        })();
        return started;
    }

    /** Waits for the session work under way, then fetches the account's year if it is older than `maxAge`. */
    async function refresh(maxAge = HOUR) {
        await start();
        await queue;
        const account = owner;
        if (!account || account === 'guest' || !needsRefresh(refreshedAt, env.now(), maxAge)) return;
        enqueue(() => sync(account));
        await queue;
    }

    /** Builds the reader's year; throws (keeping any earlier year) when it failed. */
    async function calibrate(request: CalibrationRequest): Promise<DevotionalPlan> {
        await start();
        return inTurn(async () => {
            const { token, owner: account } = env.session();
            if (account === null) throw new Error('The account is still loading');
            // A signed-in year belongs to that session; a guest year is kept and offered to whoever signed in.
            const current = () => account === 'guest' || env.session().owner === account;
            const year = await calibrateYear(request, token, account, env, current);
            show(year);
            refreshedAt = env.now();
            return year;
        });
    }

    /** Back to the standard readings (on every device when signed in); throws when that failed. */
    async function useStandard(): Promise<void> {
        await start();
        return inTurn(async () => {
            await useStandardYear(env.session().token, env);
            show(null);
        });
    }

    return {
        get plan() {
            return plan;
        },
        start,
        sessionChanged,
        refresh,
        calibrate,
        useStandard,
        /** Settles when the work queued so far is done. */
        idle: () => queue,
    };
}
