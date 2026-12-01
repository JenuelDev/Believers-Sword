import { app, ipcMain } from 'electron';
import path from 'node:path';
import { BibleQuestionLibrary, type BibleQuestionRelease } from './bibleQuestionLibrary';
import {
    bibleQuestionAnswers,
    bibleQuestionCategories,
    bibleQuestionPage,
    type BibleQuestionPageArgs,
} from './bibleQuestionsQueries';

export function BibleQuestionsEvents(): void {
    const bundled = app.isPackaged
        ? path.join(process.resourcesPath, 'questions', 'questions.db')
        : path.resolve('contents', 'grow', 'questions', 'questions.db');
    const library = new BibleQuestionLibrary(bundled, path.join(app.getPath('userData'), 'bible-questions'));

    ipcMain.handle('bibleQuestions:categories', () => library.read(bibleQuestionCategories));
    ipcMain.handle('bibleQuestions:page', (_event, args: BibleQuestionPageArgs) =>
        library.read(db => bibleQuestionPage(db, args ?? {})));
    ipcMain.handle('bibleQuestions:answers', (_event, questionId: number) =>
        library.read(db => bibleQuestionAnswers(db, questionId)));
    ipcMain.handle('bibleQuestions:version', () => library.version());
    ipcMain.handle('bibleQuestions:install', (_event, release: BibleQuestionRelease, bytes: Uint8Array) =>
        library.install(release, bytes));
}
