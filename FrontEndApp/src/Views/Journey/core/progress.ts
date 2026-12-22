// One owner's Journey progress on this device: what the server last said, plus the outbox of
// writes it hasn't confirmed. Mirrors mobile `journey_progress_store.dart`. Type imports only.
import type { JourneyStage, JourneyStreak } from './models';

export interface JourneyOutboxItem {
    type: 'step' | 'skip_test';
    /** The step id, or the stage id of a skip test. */
    id: number;
    request_id: string;
    day: string;
    correct?: number;
    total?: number;
    /** Diamonds this item adds to the shown balance until the server confirms it. */
    credit: number;
}

export interface JourneyRecord {
    server_steps: number[];
    server_stages: Record<string, string>;
    server_diamonds: number;
    server_streak: JourneyStreak;
    outbox: JourneyOutboxItem[];
    days: string[];
}

export const MAX_DAYS = 400;

export const emptyRecord = (): JourneyRecord => ({
    server_steps: [], server_stages: {}, server_diamonds: 0,
    server_streak: { current: 0, best: 0, today_done: false }, outbox: [], days: [],
});

const isInt = (value: unknown): value is number => Number.isInteger(value);

/** Unreadable data starts over; the next pull restores the account's. */
export function parseRecord(raw: string | null): JourneyRecord {
    if (!raw) return emptyRecord();
    try {
        const data = JSON.parse(raw);
        const record = emptyRecord();
        record.server_steps = (data.server_steps ?? []).filter(isInt);
        for (const [id, via] of Object.entries(data.server_stages ?? {})) record.server_stages[id] = String(via);
        record.server_diamonds = isInt(data.server_diamonds) ? data.server_diamonds : 0;
        record.server_streak = streakFrom(data.server_streak);
        record.outbox = (data.outbox ?? []).filter((item: any) =>
            (item?.type === 'step' || item?.type === 'skip_test') && isInt(item.id) && typeof item.request_id === 'string');
        record.days = (data.days ?? []).map(String);
        return record;
    } catch {
        return emptyRecord();
    }
}

export function streakFrom(value: any): JourneyStreak {
    return {
        current: isInt(value?.current) ? value.current : 0,
        best: isInt(value?.best) ? value.best : 0,
        today_done: value?.today_done === true,
    };
}

/** The batch item the backend reads. */
export function toApi(item: JourneyOutboxItem) {
    const { credit: _credit, ...rest } = item;
    return rest;
}

/** Diamonds shown: the server's balance plus what the outbox will add. */
export const diamondsOf = (record: JourneyRecord) =>
    record.server_diamonds + record.outbox.reduce((sum, item) => sum + item.credit, 0);

export function addDay(record: JourneyRecord, day: string) {
    if (record.days.includes(day)) return;
    record.days.push(day);
    if (record.days.length > MAX_DAYS) {
        record.days.sort();
        record.days.splice(0, record.days.length - MAX_DAYS);
    }
}

/** Counts an item the server accepted as the server's, so it stays done when the pull after it fails. */
export function settle(record: JourneyRecord, item: JourneyOutboxItem, stageSteps: number[], earned?: number) {
    record.server_diamonds += Number.isInteger(earned) ? earned! : item.credit;
    const steps = new Set(record.server_steps);
    if (item.type === 'skip_test') {
        record.server_stages[String(item.id)] = 'skip_test';
        stageSteps.forEach((id) => steps.add(id));
    } else {
        steps.add(item.id);
    }
    record.server_steps = [...steps];
}

/** Takes the server's state from `GET /api/journey/progress`. */
export function applySummary(record: JourneyRecord, summary: any) {
    if (!summary || !Array.isArray(summary.steps)) throw new Error('Not Journey progress');
    record.server_steps = summary.steps.filter(isInt);
    record.server_stages = {};
    for (const row of Array.isArray(summary.stages) ? summary.stages : []) {
        if (isInt(row?.stage_id)) record.server_stages[String(row.stage_id)] = String(row.via);
    }
    if (isInt(summary.diamonds)) record.server_diamonds = summary.diamonds;
    record.server_streak = streakFrom(summary.streak);
}

/** Moves a guest's record into this one: its outbox goes after ours and its days join ours. */
export function adopt(record: JourneyRecord, guest: JourneyRecord) {
    const sent = new Set(record.outbox.map((item) => item.request_id));
    record.outbox.push(...guest.outbox.filter((item) => !sent.has(item.request_id)));
    guest.days.forEach((day) => addDay(record, day));
}

/**
 * What is done on the device: the server's steps and stages with the outbox applied. A stage is
 * finished when the server says so, a skip test for it is queued, or every one of its steps is done.
 */
export function doneOf(record: JourneyRecord, path: JourneyStage[]) {
    const steps = new Set(record.server_steps);
    const stages = new Set(Object.keys(record.server_stages).map(Number));
    const byId = new Map(path.map((stage) => [stage.id, stage]));
    for (const item of record.outbox) {
        if (item.type === 'step') {
            steps.add(item.id);
        } else {
            stages.add(item.id);
            byId.get(item.id)?.steps.forEach((s) => steps.add(s.id));
        }
    }
    for (const stage of path) {
        if (stage.steps.length && stage.steps.every((s) => steps.has(s.id))) stages.add(stage.id);
    }
    return { steps, stages };
}
