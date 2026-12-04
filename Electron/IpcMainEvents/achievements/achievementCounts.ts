import { ipcMain } from 'electron';
import { StoreDB } from '../../DataBase/DataBase';

/** The counts behind the Achievements "Milestones" shelf (web: GET /api/achievements/counts). */
export default () => {
    ipcMain.handle('countAchievementData', async () => {
        // `key` has no unique constraint on desktop, so verses are counted rather than rows.
        const distinct = async (table: string) =>
            Number((await StoreDB(table).countDistinct({ total: 'key' }).first())?.total ?? 0);
        const rows = async (table: string) =>
            Number((await StoreDB(table).count({ total: '*' }).first())?.total ?? 0);
        const [highlights, notes, clipNotes, bookmarks] = await Promise.all([
            distinct('highlights'),
            rows('notes'),
            rows('clip_notes'),
            distinct('bookmarks'),
        ]);
        return { highlights, notes, clipNotes, bookmarks };
    });
};
