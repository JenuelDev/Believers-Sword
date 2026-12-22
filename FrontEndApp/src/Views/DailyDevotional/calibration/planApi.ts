import axios from 'axios';

// The calibration endpoints (backend docs/devotionals.md): the options, the guest download and the signed-in reader's
// stored year. The same requests as the mobile app's DevotionalPlanApi.

const timeout = 15000;

/** The reader's answers and the local date (YYYY-MM-DD) their year starts. */
export interface CalibrationRequest {
    languageCode: string;
    startDate: string;
    lifeStages: string[];
    faithStage: string | null;
    goals: string[];
    categories: string[];
    topics: string[];
    includeDeuterocanonical: boolean;
}

/** What a reader may choose, from /api/devotional/calibration-options. */
export interface CalibrationOptions {
    languageCode: string;
    publishedCount: number;
    lifeStages: string[];
    faithStages: string[];
    goals: string[];
    categories: string[];
    topics: string[];
}

export interface RequestBody {
    language_code: string;
    start_date: string;
    answers: {
        life_stages: string[];
        faith_stage?: string;
        goals: string[];
        categories: string[];
        topics: string[];
        include_deuterocanonical: boolean;
    };
    entry_ids?: number[];
}

/** A request that did not get the API's own answer; `status` when the server answered. */
export class PlanApiError extends Error {
    status: number | null;

    constructor(message: string, status: number | null = null) {
        super(message);
        this.name = 'PlanApiError';
        this.status = status;
    }
}

type Config = { headers: Record<string, string>; timeout?: number };

/** The slice of axios the API uses (a fake in tests). */
export interface PlanHttp {
    get(url: string, config: Config): Promise<{ data: unknown }>;
    delete(url: string, config: Config): Promise<{ data: unknown }>;
    post(url: string, body: unknown, config: Config): Promise<{ data: unknown }>;
    put(url: string, body: unknown, config: Config): Promise<{ data: unknown }>;
}

export function requestBody(request: CalibrationRequest, entryIds?: number[]): RequestBody {
    const body: RequestBody = {
        language_code: request.languageCode,
        start_date: request.startDate,
        answers: {
            life_stages: request.lifeStages,
            ...(request.faithStage ? { faith_stage: request.faithStage } : {}),
            goals: request.goals,
            categories: request.categories,
            topics: request.topics,
            include_deuterocanonical: request.includeDeuterocanonical,
        },
    };
    if (entryIds) body.entry_ids = entryIds;
    return body;
}

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);

const isObject = (value: unknown): value is Record<string, unknown> =>
    !!value && typeof value === 'object' && !Array.isArray(value);

export function createPlanApi(baseUrl: string, http: PlanHttp) {
    const path = `${baseUrl}/api/devotional/plan`;
    const headers = (token?: string): Config => ({
        headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        timeout,
    });

    /** Rejects a failed request or anything but the API's own JSON (e.g. a captive portal's page). */
    async function call(request: Promise<{ data: unknown }>, success: boolean): Promise<Record<string, unknown>> {
        let data: unknown;
        try {
            ({ data } = await request);
        } catch (error) {
            const status = (error as { response?: { status?: number } })?.response?.status ?? null;
            throw new PlanApiError(status ? `HTTP ${status}` : 'Request failed', status);
        }
        if (!isObject(data)) throw new PlanApiError('Not the devotional API');
        if (success && data.status !== 'success') throw new PlanApiError('Not a success');
        return data;
    }

    return {
        async fetchOptions(languageCode: string): Promise<CalibrationOptions> {
            const data = await call(
                http.get(`${baseUrl}/api/devotional/calibration-options?language_code=${encodeURIComponent(languageCode)}`, headers()),
                false,
            );
            return {
                languageCode: typeof data.language_code === 'string' ? data.language_code : languageCode,
                publishedCount: typeof data.published_count === 'number' ? data.published_count : 0,
                lifeStages: strings(data.life_stages),
                faithStages: strings(data.faith_stages),
                goals: strings(data.goals),
                categories: strings(data.categories),
                topics: strings(data.topics),
            };
        },

        /** A guest's year, built by the server and kept only on this device. */
        async downloadYear(request: CalibrationRequest): Promise<Record<string, unknown>> {
            return call(http.post(`${baseUrl}/api/devotional/download`, { ...requestBody(request), days: 365 }, headers()), false);
        },

        /** The account's year, or null before calibrating. */
        async fetchPlan(token: string): Promise<Record<string, unknown> | null> {
            const data = await call(http.get(path, headers(token)), true);
            return isObject(data.plan) ? data.plan : null;
        },

        /** Calibrates the account (the server builds the year), or uploads this device's year as-is. */
        async savePlan(token: string, request: CalibrationRequest, entryIds?: number[]): Promise<Record<string, unknown>> {
            const data = await call(http.put(path, requestBody(request, entryIds), headers(token)), true);
            if (!isObject(data.plan)) throw new PlanApiError('No plan in the answer');
            return data.plan;
        },

        async deletePlan(token: string): Promise<void> {
            await call(http.delete(path, headers(token)), true);
        },
    };
}

export type PlanApi = ReturnType<typeof createPlanApi>;

export const planApi: PlanApi = createPlanApi(import.meta.env?.VITE_API_BASE_URL ?? '', axios as unknown as PlanHttp);
