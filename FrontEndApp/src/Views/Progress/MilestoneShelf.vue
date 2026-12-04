<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { earnedMilestones, milestones, milestoneStatus, type MilestoneCounts } from './milestones';
import AchievementPictureCard from './AchievementPictureCard.vue';

// earnedOnly: the "All" view of My Badges — only the goals already reached.
const props = defineProps<{ counts: MilestoneCounts; loading: boolean; failed: boolean; earnedOnly?: boolean }>();
defineEmits<{ (event: 'retry'): void }>();
const { t } = useI18n();
const shown = computed(() => props.earnedOnly ? earnedMilestones(props.counts) : milestones);
</script>

<template>
    <section class="achievement-collection picture-shelf">
        <h2>{{ t('achievementMilestoneShelf') }}</h2>
        <div v-if="failed" role="status">
            {{ t('achievementLoadError') }}
            <button class="achievement-solid-button" type="button" @click="$emit('retry')">{{ t('achievementRetry') }}</button>
        </div>
        <div class="picture-grid" :aria-busy="loading && !failed">
            <AchievementPictureCard v-for="milestone in shown" :key="milestone.key" :art="milestone.art"
                :name="t(milestone.nameKey)" :description="t(milestone.descriptionKey, { count: milestone.goal })"
                :status="loading ? undefined : milestoneStatus(milestone, counts)"
                :count="counts[milestone.source] ?? 0" :goal="milestone.goal" />
        </div>
    </section>
</template>
