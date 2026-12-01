import { defineStore } from 'pinia';
import { ref } from 'vue';

type StoreStatus = 'idle' | 'checking' | 'available' | 'installing' | 'up-to-date' | 'installed' | 'error';

export const useMicrosoftStoreUpdates = defineStore('microsoftStoreUpdates', () => {
    const status = ref<StoreStatus>('idle');
    const error = ref('');
    const showPrompt = ref(false);
    let startupChecked = false;
    let checkInFlight: Promise<boolean> | undefined;

    function check(): Promise<boolean> {
        if (checkInFlight) return checkInFlight;
        if (status.value === 'installing' || status.value === 'installed') return Promise.resolve(false);

        status.value = 'checking';
        error.value = '';
        checkInFlight = (async () => {
            try {
                const result = await window.browserWindow.checkForUpdates();
                if (!result.success) throw new Error(result.error ?? 'Could not check for updates.');
                status.value = result.updateAvailable ? 'available' : 'up-to-date';
                return status.value === 'available';
            } catch (failure) {
                status.value = 'error';
                error.value = failure instanceof Error ? failure.message : 'Could not check for updates.';
                return false;
            }
        })().finally(() => { checkInFlight = undefined; });
        return checkInFlight;
    }

    async function checkOnStartup() {
        if (startupChecked || !window.isElectron) return;
        startupChecked = true;
        try {
            const config = await window.browserWindow.getUpdateConfig();
            if (config.provider === 'microsoft-store' && config.canCheckForUpdates && await check()) {
                showPrompt.value = status.value === 'available';
            }
        } catch {
            // A missing bridge or failed startup check should not interrupt opening the app.
        }
    }

    async function install() {
        if (status.value !== 'available') return;
        status.value = 'installing';
        error.value = '';
        try {
            const result = await window.browserWindow.installStoreUpdate();
            if (!result.success || !result.status) {
                throw new Error(result.error ?? 'Could not install the update. Try opening Microsoft Store.');
            }
            if (result.status === 'canceled') {
                status.value = 'available';
                return;
            }
            status.value = result.status === 'installed' ? 'installed' : 'up-to-date';
            showPrompt.value = false;
        } catch (failure) {
            status.value = 'available';
            error.value = failure instanceof Error ? failure.message : 'Could not install the update.';
        }
    }

    async function openStore() {
        try {
            const result = await window.browserWindow.openStoreUpdates();
            if (!result.success) throw new Error(result.error ?? 'Could not open Microsoft Store.');
            error.value = '';
            showPrompt.value = false;
        } catch (failure) {
            error.value = failure instanceof Error ? failure.message : 'Could not open Microsoft Store.';
        }
    }

    return { status, error, showPrompt, check, checkOnStartup, install, openStore };
});
