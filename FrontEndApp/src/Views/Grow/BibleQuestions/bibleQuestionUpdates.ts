import type { BibleQuestionRelease } from './bibleQuestions';

const api = `${import.meta.env.VITE_API_BASE_URL ?? ''}/api/bible-questions`;
const maxBytes = 10 * 1024 * 1024;

export async function checkBibleQuestionUpdate(): Promise<BibleQuestionRelease | null> {
    const installed = await window.browserWindow.getInstalledBibleQuestionVersion!();
    const response = await fetch(`${api}/version`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(20_000),
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error('Could not check for Bible Questions updates.');
    const release: BibleQuestionRelease = await response.json();
    if (release?.schema_version !== 3 || !Number.isSafeInteger(release.version) || release.version <= 0 ||
        !Number.isSafeInteger(release.size) || release.size <= 0 || release.size > maxBytes ||
        typeof release.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(release.sha256)) {
        throw new Error('Invalid Bible Questions version information.');
    }
    return release.version > installed ? release : null;
}

export async function downloadBibleQuestionUpdate(release: BibleQuestionRelease): Promise<void> {
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 60_000);
    try {
        const response = await fetch(`${api}/download/${release.version}`, { signal: abort.signal });
        if (!response.ok || !response.body) throw new Error('Could not download Bible Questions.');
        const data = new Uint8Array(release.size);
        const stream = response.body.getReader();
        let length = 0;
        while (true) {
            const { done, value } = await stream.read();
            if (done) break;
            if (length + value.byteLength > data.byteLength) throw new Error('Bible Questions download is too large.');
            data.set(value, length);
            length += value.byteLength;
        }
        if (length !== data.byteLength) throw new Error('Bible Questions download is incomplete.');
        await window.browserWindow.installBibleQuestions!(release, data);
    } finally {
        clearTimeout(timeout);
        abort.abort();
    }
}
