import { inject, onBeforeUnmount, provide, type InjectionKey } from 'vue';
import { bibleBooks } from '../../util/books';
import SESSION from '../../util/session';
import { migrateReplacedVersions, resolveAvailableVersions } from '../../util/bibleVersions';
import { useModuleStore } from '../../store/moduleStore';
import { getBibleService } from '../../services/BibleService';
import { createBibleVerseLoader } from '../../util/webBridge/bibleVerseCache';
import { apiRequest } from '../../util/webBridge/http';
import { createBiblePassagePreview } from '../../components/BiblePassage/biblePassagePreview';
import { chapterVerses, type JourneyVerseRef } from './core/tokens';

/** "Genesis 1:3" or "Genesis 1:3-5". */
export function refLabel(ref: JourneyVerseRef): string {
    const book = bibleBooks.find((item) => item.book_number === ref.book);
    return `${book?.title ?? ref.book} ${chapterVerses(ref)}`;
}

const openKey: InjectionKey<(ref: JourneyVerseRef) => void> = Symbol('journeyOpenVerse');

/**
 * Called once by the Journey page: owns the passage preview (render it with BiblePassageModal) and
 * lets every JourneyText below open verses in the user's selected Bible, above the Journey.
 */
export function provideJourneyVerses() {
    const moduleStore = useModuleStore();
    const webChapter = createBibleVerseLoader((path) => apiRequest<any[]>(path));
    const preview = createBiblePassagePreview((version, book, chapter) => window.isElectron
        ? getBibleService().getVerses({ bible_versions: [version], book_number: book, selected_chapter: chapter })
        : webChapter(version, book, chapter));
    onBeforeUnmount(() => preview.close());

    function open(ref: JourneyVerseRef) {
        const book = bibleBooks.find((item) => item.book_number === ref.book);
        if (!book) return;
        let settings: Record<string, unknown> = {};
        try { settings = SESSION.getAll(); } catch { /* Shows the missing-version state. */ }
        const stored = settings['stored-selected-versions'];
        const available = moduleStore.bibleLists.map((item) => item.file_name);
        const versions = Array.isArray(stored) ? stored : resolveAvailableVersions(['bs_KJV - 1769.SQLite3'], available);
        const primary = typeof versions[0] === 'string' && versions[0].trim() ? versions[0] : null;
        const version = primary && window.isElectron ? migrateReplacedVersions([primary])[0] : primary;
        const module = moduleStore.bibleLists.find((item) => item.file_name === version);
        const size = Number(settings['font-size-of-show-chapter']);
        void preview.open({
            reference: {
                book, chapter: ref.chapter, endChapter: ref.chapter,
                startVerse: ref.startVerse, endVerse: ref.endVerse, label: refLabel(ref),
            },
            version,
            versionLabel: module?.short_name || module?.title || version?.replace(/\.SQLite3$/i, '') || '',
            fontSize: Number.isFinite(size) && size >= 10 && size <= 35 ? size : 15,
            fontFamily: typeof settings['font-family-of-show-chapter'] === 'string' ? settings['font-family-of-show-chapter'] : '',
        });
    }

    provide(openKey, open);
    return preview;
}

/** Opens a verse in the Journey's passage dialog (a no-op outside the Journey page). */
export function useJourneyVerse() {
    return inject(openKey, () => {});
}
