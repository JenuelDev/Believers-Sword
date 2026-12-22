<script setup lang="ts">
import { computed } from 'vue';
import { NButton, NIcon } from 'naive-ui';
import { Location24Regular } from '@vicons/fluent';
import { useI18n } from 'vue-i18n';
import type { JourneyStage, JourneyStep } from '../core/models';
import JourneyText from '../components/JourneyText.vue';
import JourneyStepFrame from './JourneyStepFrame.vue';
import JourneyMapPlot from './JourneyMapPlot.vue';
import { mapPlaces, mapRoute, mapsUrl, type JourneyMapPlace } from './journeyMap';

// A `map` step: the places of the passage on a simple plot (no map tiles), the route between them
// when there is one, and each place listed with a link to open it in Google Maps.
// Mirrors mobile journey_map_screen.dart.
const props = defineProps<{ stage: JourneyStage; step: JourneyStep }>();
const emit = defineEmits<{ exit: [] }>();
const { t } = useI18n();

const indexed = computed(() => mapPlaces(props.step.payload));
const places = computed(() => indexed.value.map((p) => p.place));
const route = computed(() => mapRoute(props.step.payload, indexed.value));
const caption = computed(() => {
    const raw = props.step.payload?.caption;
    return typeof raw === 'string' ? raw.trim() : '';
});

function openInMaps(place: JourneyMapPlace) {
    const url = mapsUrl(place);
    if (window.isElectron && window.browserWindow?.openExternal) {
        void window.browserWindow.openExternal(url);
    } else {
        window.open(url, '_blank', 'noopener');
    }
}
</script>

<template>
    <JourneyStepFrame :stage="stage" :step="step" :label="t('journeyContinue')" @exit="emit('exit')">
        <h1 class="map-title">{{ step.title }}</h1>
        <JourneyMapPlot v-if="places.length" class="map-plot-box" :places="places" :route="route" />
        <p v-if="caption" class="map-caption"><JourneyText :text="caption" /></p>
        <section v-if="places.length" class="map-places">
            <h2 class="map-places-title">{{ t('journeyPlaces') }}</h2>
            <div v-for="place in places" :key="place.number" class="place-card">
                <span class="place-number">{{ place.number }}</span>
                <div class="place-main">
                    <div class="place-name">{{ place.name }}</div>
                    <div v-if="place.ref" class="place-ref"><JourneyText :text="place.ref" /></div>
                    <NButton text type="primary" size="small" class="place-open" @click="openInMaps(place)">
                        <template #icon><NIcon><Location24Regular /></NIcon></template>
                        {{ t('journeyOpenInMaps') }}
                    </NButton>
                </div>
            </div>
        </section>
    </JourneyStepFrame>
</template>

<style scoped>
.map-title { margin: 0 0 16px; font-size: 1.6rem; font-weight: 700; line-height: 1.3; }
.map-caption { margin: 14px 0 0; font-size: 17px; line-height: 1.6; }
.map-places { margin-top: 22px; }
.map-places-title { margin: 0 0 8px; font-size: 1.1rem; font-weight: 700; }
.place-card {
    display: flex; gap: 12px; align-items: flex-start; margin-bottom: 10px; padding: 12px 14px; border-radius: 12px;
    border: 1px solid var(--theme-border); background: var(--theme-bg-soft);
}
.place-number {
    flex: 0 0 auto; width: 28px; height: 28px; display: grid; place-items: center; border-radius: 999px;
    background: var(--primary-color); color: var(--primary-foreground, #fff); font-size: 12px; font-weight: 700;
}
.place-main { flex: 1; min-width: 0; }
.place-name { font-weight: 700; }
.place-ref { margin-top: 2px; color: var(--theme-text-soft); }
.place-open { margin-top: 6px; }
</style>
