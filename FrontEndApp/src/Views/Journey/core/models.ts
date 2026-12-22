// Journey content as the backend delivers it (backend `docs/journey.md`, "Delivery"), read
// defensively. No runtime imports, so node --test can load it directly.

export type JourneyKind = 'learn' | 'game' | 'map' | 'lesson' | 'review' | string;
export type JourneyQuestionType = 'qa' | 'tf' | 'fp' | string;

export interface JourneyImageRef { source?: string; revision: string; name: string }

export interface JourneyQuestion {
    id: number;
    key: string;
    type: JourneyQuestionType;
    payload: Record<string, any>;
}

export interface JourneyStep {
    id: number;
    key: string;
    kind: JourneyKind;
    title: string;
    passages: string[];
    diamonds: number;
    payload: Record<string, any>;
    questions: JourneyQuestion[];
}

export interface JourneyStage {
    id: number;
    key: string;
    number: number;
    book_number: number;
    title: string;
    summary: string;
    passages: string[];
    steps: JourneyStep[];
}

export interface JourneyPackImage { revision: string; name: string; url?: string | null }

export interface JourneyPack {
    release_revision: number;
    stages: JourneyStage[];
    next_after: number | null;
    images: JourneyPackImage[];
}

export interface JourneyStreak { current: number; best: number; today_done: boolean }

const object = (value: unknown): Record<string, any> =>
    value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, any> : {};
const list = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const int = (value: unknown, fallback = 0) => Number.isInteger(value) ? value as number : fallback;
const text = (value: unknown) => typeof value === 'string' ? value : '';

function question(raw: unknown): JourneyQuestion {
    const data = object(raw);
    return { id: int(data.id), key: text(data.key), type: text(data.type), payload: object(data.payload) };
}

function step(raw: unknown): JourneyStep {
    const data = object(raw);
    return {
        id: int(data.id), key: text(data.key), kind: text(data.kind), title: text(data.title),
        passages: list(data.passages).map(String), diamonds: int(data.diamonds),
        payload: object(data.payload), questions: list(data.questions).map(question),
    };
}

export function parseStage(raw: unknown): JourneyStage {
    const data = object(raw);
    return {
        id: int(data.id), key: text(data.key), number: int(data.number), book_number: int(data.book_number),
        title: text(data.title), summary: text(data.summary), passages: list(data.passages).map(String),
        steps: list(data.steps).map(step),
    };
}

/** A pack, or an error when it is not the API's own reply. */
export function parsePack(raw: unknown): JourneyPack {
    const data = object(raw);
    if (!Array.isArray(data.stages) || !Number.isInteger(data.release_revision)) throw new Error('Not a Journey pack');
    return {
        release_revision: data.release_revision,
        stages: data.stages.map(parseStage),
        next_after: Number.isInteger(data.next_after) ? data.next_after : null,
        images: list(data.images).map((image) => {
            const row = object(image);
            return { revision: text(row.revision), name: text(row.name), url: typeof row.url === 'string' ? row.url : null };
        }),
    };
}

export const isGameStep = (s: JourneyStep) => s.kind === 'game' || s.kind === 'review';

/** `qa`: the question; `tf`: the statement. */
export const promptOf = (q: JourneyQuestion) => text(q.payload.question ?? q.payload.statement);
export const optionsOf = (q: JourneyQuestion) => list(q.payload.options).map(String);
/** `fp`: the word, upper case. */
export const wordOf = (q: JourneyQuestion) => text(q.payload.word).toUpperCase();
export const imagesOf = (q: JourneyQuestion): JourneyImageRef[] => list(q.payload.images).map((image) => {
    const row = object(image);
    return { source: text(row.source), revision: text(row.revision), name: text(row.name) };
});

/** Whether this app can play it: a known type with a usable payload, so a bad question never makes a step impossible to win. */
export function isPlayable(q: JourneyQuestion): boolean {
    const answer = q.payload.answer;
    switch (q.type) {
        case 'qa': {
            const options = optionsOf(q);
            return options.length >= 2 && Number.isInteger(answer) && answer >= 0 && answer < options.length;
        }
        case 'tf': return typeof answer === 'boolean';
        case 'fp': return wordOf(q).replace(/ /g, '').length > 0 && imagesOf(q).length === 4;
        default: return false;
    }
}

export const playableQuestions = (s: JourneyStep) => s.questions.filter(isPlayable);

/** The skip test: every playable question of the stage's game steps (not the review). */
export const skipTestQuestions = (stage: JourneyStage) =>
    stage.steps.filter((s) => s.kind === 'game').flatMap(playableQuestions);

export const imageFileName = (revision: string, name: string) => `${revision}-${name}`;
