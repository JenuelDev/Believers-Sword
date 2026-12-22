// Stage card art: illustrations bundled at `src/assets/journey/art/<stage key>.webp`
// (sources and how to add one: Believers Sword App `docs/journey-art.md`). Mirrors mobile
// `journey_art.dart`, which lists the same files. A stage without a file shows a plain card.
const files = import.meta.glob('../../../assets/journey/art/*.webp', {
    eager: true, query: '?url', import: 'default',
}) as Record<string, string>;

const byKey = new Map(Object.entries(files).map(([path, url]) => [path.replace(/^.*\/|\.webp$/g, ''), url]));

/** The URL of `stageKey`'s card art, or null when it has none. */
export const stageArt = (stageKey: string): string | null => byKey.get(stageKey) ?? null;
