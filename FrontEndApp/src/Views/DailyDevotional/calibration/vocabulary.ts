// Localized labels for the devotional vocabulary (life stages, faith stages, goals, categories and tags), from
// vocabularyLabels.json, a byte-identical copy of the mobile app's assets/devotional/vocabulary_labels.json. A slug the
// file doesn't know yet (new content) reads as its humanized slug.

export type VocabularyField = 'life_stages' | 'faith_stages' | 'goals' | 'categories' | 'tags';
export type VocabularyLabels = Record<string, Record<string, Record<string, string>>>;

const languages: Record<string, string> = { English: 'en', Korean: 'ko', Filipino: 'tl', Portuguese: 'pt' };

/** The label language for a desktop locale name; the others read English. */
export function vocabularyLanguage(locale: string): string {
    return languages[locale] ?? 'en';
}

/** "work-stress" → "Work stress". */
export function humanizeSlug(slug: string): string {
    const text = slug.replace(/-/g, ' ').trim();
    return text ? text[0].toUpperCase() + text.slice(1) : slug;
}

export function createVocabulary(labels: VocabularyLabels) {
    return {
        label(field: VocabularyField, slug: string, locale: string): string {
            const entry = labels[field]?.[slug];
            const text = entry?.[vocabularyLanguage(locale)] ?? entry?.en;
            return text?.trim() ? text : humanizeSlug(slug);
        },

        /** `slugs` in the label file's order, unknown ones after them by name. */
        ordered(field: VocabularyField, slugs: string[]): string[] {
            const position = new Map(Object.keys(labels[field] ?? {}).map((slug, index) => [slug, index]));
            return [...new Set(slugs)].sort((a, b) => {
                const pa = position.get(a);
                const pb = position.get(b);
                if (pa !== undefined && pb !== undefined) return pa - pb;
                if (pa !== undefined) return -1;
                if (pb !== undefined) return 1;
                return a.localeCompare(b);
            });
        },
    };
}

export type Vocabulary = ReturnType<typeof createVocabulary>;
