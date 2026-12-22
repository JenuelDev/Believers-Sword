<script setup lang="ts">
import { computed } from 'vue';
import { projectPlaces, routeLeg, type JourneyMapPlace } from './journeyMap';

// A tile-free map: the places projected into the box (equirectangular, longitude scaled by the
// cosine of the middle latitude), numbered pins and the route as a dashed line with arrows.
// Mirrors mobile journey_map_plot.dart.
const props = defineProps<{ places: JourneyMapPlace[]; route: number[] }>();

const WIDTH = 640;
const HEIGHT = 480;
const PADDING = 36;
const PIN = 13;
const GRID = 32;

const points = computed(() => projectPlaces(props.places, WIDTH, HEIGHT, PADDING));
const gridX = computed(() => Array.from({ length: Math.ceil(WIDTH / GRID) - 1 }, (_, i) => (i + 1) * GRID));
const gridY = computed(() => Array.from({ length: Math.ceil(HEIGHT / GRID) - 1 }, (_, i) => (i + 1) * GRID));
const legs = computed(() => {
    const out = [];
    for (let i = 0; i + 1 < props.route.length; i++) {
        const from = points.value[props.route[i]];
        const to = points.value[props.route[i + 1]];
        const leg = from && to ? routeLeg(from, to, PIN) : null;
        if (leg) out.push({ ...leg, arrowPoints: leg.arrow.map((p) => `${p.x},${p.y}`).join(' ') });
    }
    return out;
});
const label = computed(() => props.places.map((p) => `${p.number}. ${p.name}`).join(', '));
</script>

<template>
    <div class="map-plot">
        <svg :viewBox="`0 0 ${WIDTH} ${HEIGHT}`" role="img" :aria-label="label" preserveAspectRatio="xMidYMid meet">
            <rect :width="WIDTH" :height="HEIGHT" class="map-bg" />
            <g class="map-grid">
                <line v-for="x in gridX" :key="`x${x}`" :x1="x" y1="0" :x2="x" :y2="HEIGHT" />
                <line v-for="y in gridY" :key="`y${y}`" x1="0" :y1="y" :x2="WIDTH" :y2="y" />
            </g>
            <g class="map-route">
                <g v-for="(leg, index) in legs" :key="index">
                    <line :x1="leg.start.x" :y1="leg.start.y" :x2="leg.end.x" :y2="leg.end.y" class="map-route-line" />
                    <polygon :points="leg.arrowPoints" class="map-route-head" />
                </g>
            </g>
            <g v-for="(point, index) in points" :key="index" class="map-pin">
                <circle :cx="point.x" :cy="point.y" :r="PIN" />
                <text :x="point.x" :y="point.y" text-anchor="middle" dominant-baseline="central">{{ places[index].number }}</text>
            </g>
        </svg>
    </div>
</template>

<style scoped>
.map-plot { width: 100%; aspect-ratio: 4 / 3; border-radius: 16px; overflow: hidden; border: 1px solid var(--theme-border); }
.map-plot svg { display: block; width: 100%; height: 100%; }
.map-bg { fill: var(--theme-bg-soft); }
.map-grid line { stroke: var(--theme-border); stroke-width: 1; opacity: 0.6; }
.map-route-line { stroke: #e0803a; stroke-width: 3; stroke-linecap: round; stroke-dasharray: 8 6; }
.map-route-head { fill: #e0803a; }
.map-pin circle { fill: var(--primary-color); stroke: var(--primary-foreground, #fff); stroke-width: 2; }
.map-pin text { fill: var(--primary-foreground, #fff); font-size: 12px; font-weight: 700; }
</style>
