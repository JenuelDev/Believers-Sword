import { shallowRef, ref } from 'vue';
import { parseStage, imageFileName, type JourneyStage, type JourneyPack, type JourneyImageRef } from '../../Views/Journey/core/models';
import { JourneyApiError, apiBase, fetchManifest, fetchPack, imageUrl } from '../../Views/Journey/journeyApi';

// The Journey's stages on this device: the packs downloaded so far, cached in localStorage per
// backend so the path opens offline. Unlike mobile there is no bundled pack 1.
const cacheKey = 'journey_content_v1';

interface Cached {
    source: string;
    release_revision: number;
    next_after: number | null;
    stages: unknown[];
    images: Record<string, string>;
}

export function createJourneyContent() {
    const stages = shallowRef<JourneyStage[]>([]);
    const releaseRevision = ref(0);
    const nextAfter = ref<number | null>(null);
    /** Whether anything has been downloaded (`next_after` is null at the end of the path too). */
    const downloaded = ref(false);
    let raw: unknown[] = [];
    let images: Record<string, string> = {};

    function apply(data: Cached) {
        raw = data.stages;
        stages.value = raw.map(parseStage);
        releaseRevision.value = data.release_revision;
        nextAfter.value = data.next_after;
        images = data.images;
        downloaded.value = true;
    }

    /** Reads the cached stages (only those from this build's backend). */
    function load() {
        try {
            const data = JSON.parse(localStorage.getItem(cacheKey) ?? 'null');
            if (data?.source === apiBase && Array.isArray(data.stages) && Number.isInteger(data.release_revision)) {
                apply({ ...data, images: data.images && typeof data.images === 'object' ? data.images : {} });
            }
        } catch {
            // Unreadable cache: download again.
        }
    }

    function store(nextRaw: unknown[], pack: JourneyPack, nextImages: Record<string, string>) {
        const data: Cached = {
            source: apiBase, release_revision: pack.release_revision, next_after: pack.next_after,
            stages: nextRaw, images: nextImages,
        };
        apply(data);
        try {
            localStorage.setItem(cacheKey, JSON.stringify(data));
        } catch {
            // Storage full: the stages stay for this session and download again next time.
        }
    }

    const withImages = (base: Record<string, string>, pack: JourneyPack) => {
        const next = { ...base };
        for (const image of pack.images) {
            if (image.url) next[imageFileName(image.revision, image.name)] = imageUrl(image.url);
        }
        return next;
    };

    /** Downloads the path from stage 1 until it has `minStages` stages or ends, and replaces what's here. */
    async function rebuild(minStages: number, attempt = 0): Promise<boolean> {
        const nextRaw: unknown[] = [];
        let nextImages: Record<string, string> = {};
        let last: JourneyPack | null = null;
        let after: number | null = null;
        do {
            const pack = await fetchPack(after);
            if (last && pack.release_revision !== last.release_revision) {
                // Published again meanwhile: start over, once.
                if (attempt > 0) throw new JourneyApiError('The Journey keeps changing');
                return rebuild(minStages, attempt + 1);
            }
            nextRaw.push(...pack.stages);
            nextImages = withImages(nextImages, pack);
            last = pack;
            after = pack.next_after;
        } while (after !== null && nextRaw.length < minStages);
        store(nextRaw, last, nextImages);
        return true;
    }

    /** Content changes run one at a time, so two downloads never append the same pack twice. */
    let queue: Promise<unknown> = Promise.resolve();
    function serial<T>(work: () => Promise<T>): Promise<T> {
        const next = queue.then(work, work);
        queue = next.catch(() => {});
        return next;
    }

    /** Downloads the next pack. A new release or a stale path (409) refetches the whole path. */
    const extend = () => serial(extendNow);
    async function extendNow(): Promise<boolean> {
        const after = nextAfter.value;
        if (after === null) return false;
        try {
            const pack = await fetchPack(after);
            if (pack.release_revision !== releaseRevision.value) return rebuild(stages.value.length + pack.stages.length);
            if (nextAfter.value !== after) return false;
            store([...raw, ...pack.stages], pack, withImages(images, pack));
            return true;
        } catch (error) {
            if (error instanceof JourneyApiError && error.status === 409) return rebuild(stages.value.length + 1);
            throw error;
        }
    }

    /** Whether the backend has published anything (false after a manifest with revision 0). */
    const published = ref(true);

    /** Refetches the path when the backend published since it was downloaded (or nothing is here). */
    const refreshIfPublished = () => serial(refreshNow);
    async function refreshNow(): Promise<boolean> {
        const { revision } = await fetchManifest();
        published.value = revision !== 0;
        if (!downloaded.value || !stages.value.length) return revision === 0 ? false : rebuild(1);
        if (revision === 0 || revision === releaseRevision.value) return false;
        return rebuild(Math.max(1, stages.value.length));
    }

    /** The URL of a question image, or null when the pack didn't list it. */
    const image = (ref: JourneyImageRef) => images[imageFileName(ref.revision, ref.name)] ?? null;

    return { stages, nextAfter, downloaded, published, load, extend, refreshIfPublished, image };
}
