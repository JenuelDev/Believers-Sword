// The Journey's order rules and streak, as the backend applies them (backend `docs/journey.md`,
// "Progress"), so the app can play offline. Mirrors mobile `journey_rules.dart`. Type imports only.
import type { JourneyStage, JourneyStep, JourneyStreak } from './models';

export type JourneyStepState = 'done' | 'next' | 'open' | 'locked';

export interface DoneSets { steps: Set<number>; stages: Set<number> }

/** The first stage on the path not finished yet, or null at the end. */
export function currentStage(path: JourneyStage[], finished: Set<number>): JourneyStage | null {
    return path.find((stage) => !finished.has(stage.id)) ?? null;
}

/**
 * Whether a step may be played now: it is done already (a replay), its stage is finished, or its
 * stage is started or current, and every earlier step of the stage is done.
 */
export function canPlayStep(stage: JourneyStage, step: JourneyStep, current: JourneyStage | null, done: DoneSets): boolean {
    if (done.steps.has(step.id) || done.stages.has(stage.id)) return true;
    const started = stage.steps.some((s) => done.steps.has(s.id));
    if (!started && current?.id !== stage.id) return false;
    for (const earlier of stage.steps) {
        if (earlier.id === step.id) return true;
        if (!done.steps.has(earlier.id)) return false;
    }
    return false;
}

/** How a step shows on the path: done (green), next (the one to play), open (a replay in a finished stage) or locked. */
export function stepState(stage: JourneyStage, step: JourneyStep, current: JourneyStage | null, done: DoneSets): JourneyStepState {
    if (done.steps.has(step.id)) return 'done';
    if (!canPlayStep(stage, step, current, done)) return 'locked';
    return done.stages.has(stage.id) ? 'open' : 'next';
}

const dayNumber = (day: string) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
    return match ? Math.round(Date.UTC(+match[1], +match[2] - 1, +match[3]) / 86_400_000) : null;
};

/** The local day `Y-m-d`. */
export function journeyDay(now: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Consecutive played days ending today or yesterday. */
export function streakOf(days: Iterable<string>, today: string): JourneyStreak {
    const todayNumber = dayNumber(today) ?? 0;
    const numbers = [...new Set([...days].map(dayNumber).filter((n): n is number => n !== null))].sort((a, b) => a - b);
    let best = 0;
    let run = 0;
    numbers.forEach((n, i) => {
        run = i > 0 && n - numbers[i - 1] === 1 ? run + 1 : 1;
        best = Math.max(best, run);
    });
    const past = numbers.filter((n) => n <= todayNumber);
    let current = 0;
    if (past.length && todayNumber - past[past.length - 1] <= 1) {
        current = 1;
        for (let i = past.length - 1; i > 0 && past[i] - past[i - 1] === 1; i--) current++;
    }
    return { current, best, today_done: numbers.includes(todayNumber) };
}
