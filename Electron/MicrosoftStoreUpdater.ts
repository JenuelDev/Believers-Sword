import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import Log from 'electron-log';

type StoreAction = 'check' | 'install';
export type StoreUpdateStatus = 'available' | 'no-update' | 'installed' | 'canceled';

const exec = promisify(execFile);
const storeExecutable = () => path.join(process.resourcesPath, 'store-updater.exe');

export function hasMicrosoftStoreUpdater(): boolean {
    return process.platform === 'win32' && existsSync(storeExecutable());
}

export function parseStoreUpdateStatus(action: StoreAction, output: string): StoreUpdateStatus {
    const state = output.trim();
    if (state === 'no-update' || (action === 'check' && state === 'available') ||
        (action === 'install' && (state === 'installed' || state === 'canceled'))) return state;

    switch (state) {
        case 'unavailable':
            throw new Error('Microsoft Store could not identify this installation. Try opening the Store.');
        case 'low-battery':
            throw new Error('Connect your device to power and try again.');
        case 'wifi-required':
            throw new Error('Connect to Wi-Fi and try again.');
        default:
            throw new Error('Microsoft Store could not complete the request. Try opening the Store.');
    }
}

let pending: { action: StoreAction; result: Promise<StoreUpdateStatus> } | undefined;

export async function runMicrosoftStoreUpdate(action: StoreAction): Promise<StoreUpdateStatus> {
    if (!hasMicrosoftStoreUpdater()) throw new Error('Open Microsoft Store to check for updates.');
    if (pending) {
        if (pending.action === action) return pending.result;
        throw new Error('A Microsoft Store update request is already in progress.');
    }

    const result = (async () => {
        try {
            const response = await exec(storeExecutable(), [action], {
                encoding: 'utf8',
                windowsHide: true,
                maxBuffer: 16 * 1024,
                timeout: action === 'check' ? 30_000 : 0,
            });
            if (response.stderr.trim()) Log.warn('Microsoft Store updater:', response.stderr.trim());
            return parseStoreUpdateStatus(action, response.stdout);
        } catch (error) {
            Log.warn('Microsoft Store update request failed:', error);
            if (error && typeof error === 'object' && ('code' in error || 'killed' in error)) {
                throw new Error('Microsoft Store could not complete the request. Try opening the Store.');
            }
            throw error;
        }
    })().finally(() => { pending = undefined; });
    pending = { action, result };
    return result;
}
