<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { milestoneProgress, type Badge, type Mission } from './achievements';

const props = defineProps<{ mission: Mission; badge: Badge }>();
const { t } = useI18n();
const value = computed(() => milestoneProgress(props.mission, props.badge));
const label = computed(() => t('streakMissionProgress', { current: value.value, target: props.badge.days }));
</script>

<template>
    <div class="milestone-progress">
        <span>{{ label }}</span>
        <progress :value="value" :max="badge.days" :aria-label="label" />
    </div>
</template>
