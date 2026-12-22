import { app, ipcMain } from 'electron';
import { promises as fs } from 'node:fs';
import path from 'node:path';

// The reader's calibrated devotional year on this computer (FrontEndApp/src/store/devotionalPlanStore.ts), so today's
// reading needs no network. Written to a `.part` file and renamed, so a crash never leaves half a year.

const file = () => path.join(app.getPath('userData'), 'devotional-plan.json');

export async function readPlan(target: string): Promise<unknown> {
    try {
        const parsed = JSON.parse(await fs.readFile(target, 'utf8'));
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
        return null;
    }
}

export async function writePlan(target: string, plan: unknown): Promise<void> {
    const temporary = `${target}.part`;
    await fs.writeFile(temporary, JSON.stringify(plan), 'utf8');
    await fs.rename(temporary, target);
}

export async function clearPlan(target: string): Promise<void> {
    await fs.rm(target, { force: true });
}

export default function DevotionalPlan() {
    ipcMain.handle('getDevotionalPlan', () => readPlan(file()));
    ipcMain.handle('saveDevotionalPlan', (_event, plan: unknown) => writePlan(file(), plan));
    ipcMain.handle('clearDevotionalPlan', () => clearPlan(file()));
}
