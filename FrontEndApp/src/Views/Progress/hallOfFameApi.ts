import axios from 'axios';

// The Hall of Fame endpoints: the public board, your own rank and "Hide my name".
const endpoint = `${import.meta.env.VITE_API_BASE_URL}/api/hall-of-fame`;
const timeout = 15000;

/** One row of the board. A hidden person has no name and no photo. */
export interface HallOfFameEntry {
    rank: number;
    name: string | null;
    hidden: boolean;
    profile_picture: string | null;
    current: number;
    best: number;
}

export interface HallOfFameBoard {
    total_ranked: number;
    entries: HallOfFameEntry[];
}

/** The signed-in user's standing; rank is null without a current streak. */
export interface HallOfFameMe {
    rank: number | null;
    current: number;
    best: number;
    hidden: boolean;
    total_ranked: number;
}

const signedIn = (token: string) => ({
    headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    timeout,
});

/** Rejects anything but the API's own reply (e.g. a captive portal's page). */
export async function fetchBoard(): Promise<HallOfFameBoard> {
    const { data } = await axios.get(endpoint, { headers: { Accept: 'application/json' }, timeout });
    if (!data || typeof data !== 'object' || !Array.isArray(data.entries) || typeof data.total_ranked !== 'number') {
        throw new Error('Not the Hall of Fame');
    }
    return data as HallOfFameBoard;
}

export async function fetchMe(token: string): Promise<HallOfFameMe> {
    const { data } = await axios.get(`${endpoint}/me`, signedIn(token));
    if (!data || typeof data !== 'object' || typeof data.current !== 'number') throw new Error('Not the Hall of Fame');
    return data as HallOfFameMe;
}

export async function setHidden(token: string, hidden: boolean): Promise<void> {
    const { data } = await axios.put(`${endpoint}/visibility`, { hidden }, signedIn(token));
    if (data?.status !== 'success') throw new Error('Not saved');
}
