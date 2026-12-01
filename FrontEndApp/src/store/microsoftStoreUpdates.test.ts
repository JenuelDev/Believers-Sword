import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPinia, setActivePinia } from 'pinia';
import { useMicrosoftStoreUpdates } from './microsoftStoreUpdates.ts';

const config = { provider: 'microsoft-store', canCheckForUpdates: true };

function mountStore(browserWindow: object) {
    setActivePinia(createPinia());
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
    Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: { isElectron: true, browserWindow },
    });
    return {
        store: useMicrosoftStoreUpdates(),
        restore() {
            if (previous) Object.defineProperty(globalThis, 'window', previous);
            else Reflect.deleteProperty(globalThis, 'window');
        },
    };
}

test('Store startup prompts once, while Later keeps the update available', async t => {
    let checks = 0;
    const { store, restore } = mountStore({
        getUpdateConfig: async () => config,
        checkForUpdates: async () => { checks++; return { success: true, updateAvailable: true }; },
    });
    t.after(restore);

    await store.checkOnStartup();
    assert.equal(store.status, 'available');
    assert.equal(store.showPrompt, true);
    store.showPrompt = false;
    await store.checkOnStartup();
    assert.equal(checks, 1);
    assert.equal(store.showPrompt, false);
    assert.equal(store.status, 'available');
});

test('startup does not prompt for other installers, absent updates or failed checks', async t => {
    for (const configOrError of [
        { ...config, provider: 'electron-updater' },
        { ...config, canCheckForUpdates: false },
        config,
    ]) {
        const { store, restore } = mountStore({
            getUpdateConfig: async () => configOrError,
            checkForUpdates: async () => ({ success: true, updateAvailable: false }),
        });
        try {
            await store.checkOnStartup();
            assert.equal(store.showPrompt, false);
        } finally { restore(); }
    }
    const { store, restore } = mountStore({
        getUpdateConfig: async () => config,
        checkForUpdates: async () => { throw new Error('Offline'); },
    });
    t.after(restore);
    await store.checkOnStartup();
    assert.equal(store.showPrompt, false);
    assert.equal(store.status, 'error');
});

test('the prompt and Settings share one Store install and cancellation leaves it available', async t => {
    let installs = 0;
    const { store, restore } = mountStore({
        getUpdateConfig: async () => config,
        checkForUpdates: async () => ({ success: true, updateAvailable: true }),
        installStoreUpdate: async () => {
            installs++;
            return { success: true, status: installs === 1 ? 'canceled' : 'installed' };
        },
    });
    t.after(restore);

    await store.checkOnStartup();
    await Promise.all([store.install(), store.install()]);
    assert.equal(installs, 1);
    assert.equal(store.status, 'available');
    assert.equal(store.showPrompt, true);
    await store.install();
    assert.equal(store.status, 'installed');
    assert.equal(store.showPrompt, false);
});
