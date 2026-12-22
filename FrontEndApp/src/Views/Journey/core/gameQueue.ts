// The question queue of a Journey game step or skip test. Mirrors mobile `journey_game_queue.dart`.
// Type imports only.
import type { JourneyQuestion } from './models';

/**
 * Plays [questions] in order. A step re-queues a missed question at the back until every one is
 * right; a skip test (requeue false) ends on its first miss. `firstTryCorrect` is the score sent.
 */
export class JourneyGameQueue {
    readonly questions: JourneyQuestion[];
    readonly requeue: boolean;
    private line: number[];
    private missed = new Set<number>();
    answeredRight = 0;
    firstTryCorrect = 0;
    /** Null until the current question is answered. */
    lastRight: boolean | null = null;
    failed = false;

    constructor(questions: JourneyQuestion[], requeue = true) {
        this.questions = questions;
        this.requeue = requeue;
        this.line = questions.map((_, i) => i);
    }

    get total() { return this.questions.length; }
    get isDone() { return this.line.length === 0 && !this.failed; }
    get current(): JourneyQuestion | null { return this.line.length ? this.questions[this.line[0]] : null; }
    get isAnswered() { return this.lastRight !== null; }
    get isRetry() { return this.line.length > 0 && this.missed.has(this.line[0]); }

    answer(right: boolean) {
        if (!this.line.length || this.isAnswered) return;
        const index = this.line[0];
        this.lastRight = right;
        if (right) {
            this.answeredRight++;
            if (!this.missed.has(index)) this.firstTryCorrect++;
        } else {
            this.missed.add(index);
            if (!this.requeue) this.failed = true;
        }
    }

    /** Moves on after the feedback: a missed question goes to the back of the line. */
    advance() {
        if (!this.isAnswered || this.failed) return;
        const index = this.line.shift()!;
        if (!this.lastRight) this.line.push(index);
        this.lastRight = null;
    }
}

export const qaIsRight = (q: JourneyQuestion, index: number) => q.payload.answer === index;
export const tfIsRight = (q: JourneyQuestion, value: boolean) => q.payload.answer === value;

/** The letters to place for an fp word (spaces are gaps, not slots). */
export const fpLetters = (word: string) => [...word.replace(/ /g, '')];

/** The tile pool: the word's letters plus random A-Z fillers up to [size], shuffled. */
export function fpTiles(word: string, random: () => number = Math.random, size = 12): string[] {
    const letters = fpLetters(word);
    const tiles = [...letters];
    while (tiles.length < Math.max(size, letters.length)) tiles.push(String.fromCharCode(65 + Math.floor(random() * 26)));
    for (let i = tiles.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
    }
    return tiles;
}
