<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { NButton } from 'naive-ui';
import { useI18n } from 'vue-i18n';

// Shown instead of the game at 0 energy: when the next life comes back (a live countdown) and the
// way back to the path. Desktop and web have no rewarded ads, so the player waits. When the
// countdown reaches 0 it asks the parent to re-check the lives (emits recheck).
const props = defineProps<{ nextRecoveryAt: string | null }>();
const emit = defineEmits<{ back: []; recheck: [] }>();
const { t } = useI18n();

const now = ref(Date.now());
let timer: ReturnType<typeof setInterval> | null = null;
let lastRecheck = 0;

const remaining = computed(() => {
    if (!props.nextRecoveryAt) return null;
    const at = new Date(props.nextRecoveryAt).getTime();
    return Number.isFinite(at) ? Math.max(0, at - now.value) : null;
});

const pad = (value: number) => String(value).padStart(2, '0');
/** mm:ss, or h:mm:ss from an hour up. */
const countdown = computed(() => {
    if (remaining.value === null) return '';
    const total = Math.ceil(remaining.value / 1000);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
});

function tick() {
    now.value = Date.now();
    // At 0 (or with no time known) re-check, at most every 5 seconds.
    if ((remaining.value === null || remaining.value <= 0) && now.value - lastRecheck >= 5000) {
        lastRecheck = now.value;
        emit('recheck');
    }
}

onMounted(() => {
    lastRecheck = Date.now();
    timer = setInterval(tick, 1000);
});
onBeforeUnmount(() => {
    if (timer) clearInterval(timer);
});
</script>

<template>
    <div class="no-energy">
        <div class="no-energy-icon" aria-hidden="true">&#128148;</div>
        <h2 class="no-energy-title">{{ t('journeyNoEnergyTitle') }}</h2>
        <p class="no-energy-body">{{ t('journeyNoEnergyBody') }}</p>
        <p v-if="countdown" class="no-energy-countdown" aria-live="off">{{ t('journeyNextEnergyIn', { time: countdown }) }}</p>
        <NButton type="primary" size="large" block :focusable="false" @click="emit('back')">{{ t('journeyBack') }}</NButton>
    </div>
</template>

<style scoped>
.no-energy {
    max-width: 380px; margin: 24px auto 0; padding: 32px 24px; border-radius: 24px; text-align: center;
    border: 1px solid var(--theme-border); background: var(--theme-bg-elevated);
    box-shadow: 0 12px 32px rgb(0 0 0 / 0.08);
    display: flex; flex-direction: column; align-items: center; gap: 10px;
}
.no-energy-icon {
    width: 80px; height: 80px; display: grid; place-items: center; border-radius: 999px;
    font-size: 2.2rem; background: rgb(239 68 68 / 0.15); margin-bottom: 6px;
}
.no-energy-title { margin: 0; font-size: 1.4rem; font-weight: 700; color: var(--theme-text); }
.no-energy-body { margin: 0; font-size: 0.9rem; color: var(--theme-text-soft); }
.no-energy-countdown {
    margin: 4px 0 10px; font-weight: 700; font-variant-numeric: tabular-nums; color: #ef4444;
}
</style>
