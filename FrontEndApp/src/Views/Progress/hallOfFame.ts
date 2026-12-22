// Hall of Fame display rules. No imports, so node --test can load it directly.

export type Medal = 'gold' | 'silver' | 'bronze';

/** Gold, silver and bronze for the first three ranks. */
export const medalFor = (rank: number): Medal | null =>
    rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : null;

export type YouState = 'guest' | 'loading' | 'ranked' | 'unranked';

/** Which You card to show: sign in, nothing yet, your rank, or "not ranked yet". */
export const youState = (signedIn: boolean, me: { rank: number | null } | null): YouState =>
    !signedIn ? 'guest' : me === null ? 'loading' : me.rank === null ? 'unranked' : 'ranked';

const UNSPACED_SCRIPT = /^[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/**
 * A board name with the real name hidden: the first word's first and last characters with three asterisks
 * between ("Jenuel" → "J***l"). A word of one or two characters, or one in a script written without spaces
 * (usually a full name, "김민수"), keeps only its first character ("김***"). The server masks names the same
 * way; this also covers one that still sends short names ("Maria C."). A name already masked is left alone.
 */
export const maskedName = (name: string): string => {
    const word = name.trim().split(/\s+/)[0] ?? '';
    if (word === '' || word.includes('*')) return word;
    const characters = Array.from(graphemes.segment(word), (part) => part.segment);
    const first = characters[0];
    if (characters.length <= 2 || UNSPACED_SCRIPT.test(word)) return `${first}***`;
    return `${first}***${characters[characters.length - 1]}`;
};
