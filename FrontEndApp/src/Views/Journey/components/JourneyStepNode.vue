<script setup lang="ts">
import { computed, type Component } from 'vue';
import { NIcon } from 'naive-ui';
import {
    ArrowRepeatAll24Regular, BookOpen24Regular, Checkmark24Filled, Flag24Filled, Games24Regular, Lightbulb24Regular,
    LockClosed24Filled, Map24Regular, Play24Filled,
} from '@vicons/fluent';
import { useI18n } from 'vue-i18n';
import type { JourneyStep } from '../core/models';
import { kindLabelKey, nodeSize, type JourneyNodeState } from './journeyPath';

// One node on the path (mirrors mobile `journey_step_node.dart`): a flat round button. Done is green
// with a check; the step to play is larger, in the primary colour, with a play icon inside two soft
// rings; open is outlined with its kind's icon; locked is grey with a lock. Without a step it is the
// flag closing a stage, which is not clickable. Plain circles only.
const props = defineProps<{ step?: JourneyStep; state: JourneyNodeState; label?: string }>();
const emit = defineEmits<{ select: [] }>();
const { t } = useI18n();

const size = computed(() => nodeSize(props.state));
const kindIcons: Record<string, Component> = {
    learn: BookOpen24Regular,
    game: Games24Regular,
    map: Map24Regular,
    lesson: Lightbulb24Regular,
    review: ArrowRepeatAll24Regular,
};
const icon = computed(() => {
    if (!props.step) return Flag24Filled;
    if (props.state === 'done') return Checkmark24Filled;
    if (props.state === 'next') return Play24Filled;
    if (props.state === 'locked') return LockClosed24Filled;
    return Object.prototype.hasOwnProperty.call(kindIcons, props.step.kind) ? kindIcons[props.step.kind] : BookOpen24Regular;
});
const label = computed(() => props.step ? `${t(kindLabelKey(props.step.kind))}: ${props.step.title}` : (props.label ?? ''));
</script>

<template>
    <component
        :is="step ? 'button' : 'div'"
        :type="step ? 'button' : undefined"
        class="step-node"
        :class="[state, { flag: !step }]"
        :style="{ width: `${size}px`, height: `${size}px` }"
        :aria-label="label"
        :title="label"
        :role="step ? undefined : 'img'"
        @click="step && emit('select')"
    >
        <span class="node-face" aria-hidden="true">
            <NIcon :size="Math.round(size * 0.42)"><component :is="icon" /></NIcon>
        </span>
    </component>
</template>

<style scoped>
.step-node {
    /* Locked: a light grey with a slate lock, readable in light and dark. */
    --node-face: color-mix(in srgb, var(--theme-text) 11%, var(--theme-bg-main));
    --node-ink: color-mix(in srgb, var(--theme-text) 55%, var(--theme-bg-main));
    --node-ring: transparent;
    position: relative; display: block; padding: 0; border: 0; border-radius: 50%; background: none; cursor: pointer;
}
.node-face {
    position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
    border-radius: 50%; background: var(--node-face); color: var(--node-ink);
    box-shadow: inset 0 0 0 2.5px var(--node-ring);
}
.step-node.flag { cursor: default; }
.step-node:focus-visible { outline: 3px solid var(--primary-color); outline-offset: 4px; }
.step-node:not(.flag):hover .node-face { filter: brightness(1.08); }
.step-node:not(.flag):active .node-face { scale: 0.96; }

.step-node.done { --node-face: #22a45d; --node-ink: #fff; }
.step-node.next {
    --node-face: var(--primary-color); --node-ink: var(--primary-foreground, #fff);
    /* The step to play's rings: a thin gap in the page colour, then a soft ring (8px in all). */
    box-shadow: 0 0 0 3px var(--theme-bg-main), 0 0 0 8px color-mix(in srgb, var(--primary-color) 14%, transparent);
}
.step-node.open { --node-face: var(--theme-bg-main); --node-ink: var(--primary-color); --node-ring: var(--primary-color); }
</style>
