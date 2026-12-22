import { reactive } from 'vue';

// The Journey's energy: the same 7-life pool the Practice games use (desktop Store.db over IPC,
// web the backend's /api/games/lives through the bridge). Desktop and web have no rewarded ads:
// at 0 the player waits for a life to recover (one every 2 hours).
export const MAX_LIVES = 7;

export function createJourneyLives() {
    /** `known` is false until the pool has been read (and after a failed read on web). */
    const state = reactive({ lives: MAX_LIVES, nextRecoveryAt: null as string | null, known: false });
    let timer: ReturnType<typeof setTimeout> | null = null;
    let backoff = 0;

    function schedule(previous: string | null) {
        if (timer) clearTimeout(timer);
        timer = null;
        if (!state.nextRecoveryAt || state.lives >= MAX_LIVES) return;
        const delay = new Date(state.nextRecoveryAt).getTime() - Date.now();
        // A clock ahead of the server sees a recovery "due" that isn't yet: back off instead of polling.
        backoff = delay <= 0 && previous === state.nextRecoveryAt ? Math.min(Math.max(backoff * 2, 30_000), 600_000) : 0;
        timer = setTimeout(() => void refresh(), Math.min(Math.max(delay, 0) + 500 + backoff, 2_147_483_000));
    }

    async function refresh() {
        const previous = state.nextRecoveryAt;
        try {
            state.lives = await window.browserWindow.gameGetLives();
            state.nextRecoveryAt = await window.browserWindow.gameNextRecoveryAt();
            state.known = true;
            schedule(previous);
        } catch {
            // Desktop keeps what is shown; web can't verify energy offline, so play waits.
            if (!window.isElectron) state.known = false;
        }
    }

    /** Loses one life; answers the lives left. */
    async function loseLife(): Promise<number> {
        const previous = state.nextRecoveryAt;
        state.lives = await window.browserWindow.gameLoseLife();
        state.nextRecoveryAt = await window.browserWindow.gameNextRecoveryAt();
        schedule(previous);
        return state.lives;
    }

    return Object.assign(state, { refresh, loseLife });
}
