import axios from 'axios';
import { parsePack, type JourneyPack } from './core/models';

// The Journey endpoints (backend `docs/journey.md`): published content, the user's progress and
// the Journey Hall of Fame. Every reply is checked, so a captive portal's page is an error.
export const apiBase = `${import.meta.env.VITE_API_BASE_URL}`;
const timeout = 20000;
const headers = (token?: string | null) => ({
    Accept: 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
});

/** A failed request; `status` is the HTTP status when the server answered (409: stale packs). */
export class JourneyApiError extends Error {
    constructor(message: string, readonly status: number | null = null) { super(message); }
}

async function call<T>(work: () => Promise<{ data: any }>, check: (data: any) => T): Promise<T> {
    let data: any;
    try {
        ({ data } = await work());
    } catch (error: any) {
        throw new JourneyApiError(error?.message ?? 'Request failed', error?.response?.status ?? null);
    }
    try {
        return check(data);
    } catch {
        throw new JourneyApiError('Not the Journey API');
    }
}

const isObject = (data: any) => {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('bad');
    return data;
};

/** `{revision, stage_count, pack_size, books, retired_stage_ids}`. */
export const fetchManifest = () => call(
    () => axios.get(`${apiBase}/api/journey/manifest`, { headers: headers(), timeout }),
    (data) => {
        if (!Number.isInteger(isObject(data).revision)) throw new Error('bad');
        return data as { revision: number };
    },
);

/** The stages after stage `after` (from stage 1 when null). 409 when `after` left the path. */
export const fetchPack = (after: number | null): Promise<JourneyPack> => call(
    () => axios.get(`${apiBase}/api/journey/packs${after === null ? '' : `?after=${after}`}`, { headers: headers(), timeout }),
    parsePack,
);

/** An absolute URL for a pack image URL (the backend may answer with a path). */
export const imageUrl = (url: string) => /^https?:\/\//i.test(url) ? url : `${apiBase}${url.startsWith('/') ? '' : '/'}${url}`;

export const fetchProgress = (token: string, day: string) => call(
    () => axios.get(`${apiBase}/api/journey/progress`, { params: { day }, headers: headers(token), timeout }),
    isObject,
);

/** `POST /api/journey/progress/batch`: one result per item, in order. */
export const sendBatch = (token: string, items: object[]) => call(
    () => axios.post(`${apiBase}/api/journey/progress/batch`, { items }, { headers: headers(token), timeout }),
    (data) => {
        if (!Array.isArray(isObject(data).results)) throw new Error('bad');
        return data.results as Array<{ request_id: string; status: number; result?: { diamonds_earned?: number } }>;
    },
);

export interface JourneyFameEntry {
    rank: number;
    name: string | null;
    hidden: boolean;
    profile_picture: string | null;
    stages: number;
    diamonds: number;
}
export interface JourneyFameBoard { total_ranked: number; entries: JourneyFameEntry[] }
/** Your standing; `rank` is null until you finish a stage. */
export interface JourneyFameMe { rank: number | null; stages: number; diamonds: number; total_ranked: number }
export type JourneyFamePeriod = 'week' | 'all';

export const fetchFameBoard = (period: JourneyFamePeriod) => call(
    () => axios.get(`${apiBase}/api/journey/hall-of-fame`, { params: { period }, headers: headers(), timeout }),
    (data) => {
        if (!Array.isArray(isObject(data).entries) || typeof data.total_ranked !== 'number') throw new Error('bad');
        return data as JourneyFameBoard;
    },
);

export const fetchFameMe = (token: string, period: JourneyFamePeriod) => call(
    () => axios.get(`${apiBase}/api/journey/hall-of-fame/me`, { params: { period }, headers: headers(token), timeout }),
    (data) => {
        if (typeof isObject(data).stages !== 'number') throw new Error('bad');
        return data as JourneyFameMe;
    },
);
