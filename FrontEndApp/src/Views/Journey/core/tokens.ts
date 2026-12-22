// `{{book:chapter:verse}}` tokens in Journey text (MyBible book numbers). No imports.

export interface JourneyVerseRef { book: number; chapter: number; startVerse: number; endVerse: number }
export type JourneyTextPart = { text: string; ref: JourneyVerseRef | null };

const refPattern = /^(\d{1,3}):(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?$/;

/** `10:1:3` or `10:1:3-5`; null for anything else. */
export function parseVerseRef(value: string): JourneyVerseRef | null {
    const match = refPattern.exec(value.trim());
    if (!match) return null;
    const startVerse = Number(match[3]);
    const endVerse = match[4] === undefined ? startVerse : Number(match[4]);
    if (endVerse < startVerse) return null;
    return { book: Number(match[1]), chapter: Number(match[2]), startVerse, endVerse };
}

export const chapterVerses = (ref: JourneyVerseRef) =>
    `${ref.chapter}:${ref.startVerse}${ref.endVerse === ref.startVerse ? '' : `-${ref.endVerse}`}`;

/** Splits text into plain runs and verse tokens. A token that doesn't parse stays as its text. */
export function parseJourneyText(value: string): JourneyTextPart[] {
    const parts: JourneyTextPart[] = [];
    let at = 0;
    for (const match of value.matchAll(/\{\{([^{}]*)\}\}/g)) {
        const start = match.index ?? 0;
        if (start > at) parts.push({ text: value.slice(at, start), ref: null });
        parts.push({ text: match[0], ref: parseVerseRef(match[1]) });
        at = start + match[0].length;
    }
    if (at < value.length) parts.push({ text: value.slice(at), ref: null });
    return parts;
}
