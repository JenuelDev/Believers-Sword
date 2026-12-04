<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { discoverBadges, discoverState, earnedDiscover } from './discover';
import AchievementPictureCard from './AchievementPictureCard.vue';

// earnedOnly: the "All" view of My Badges — only the badges already earned.
const props = defineProps<{ earned: ReadonlySet<string>; earnedOnly?: boolean }>();
const { t } = useI18n();
const platform = window.isElectron ? 'desktop' : 'web';
const cards = computed(() => (props.earnedOnly ? earnedDiscover(props.earned) : discoverBadges)
    .map((badge) => ({ badge, ...discoverState(badge, props.earned, platform) })));
</script>

<template>
    <section class="achievement-collection picture-shelf">
        <h2>{{ t('achievementDiscoverShelf') }}</h2>
        <div class="picture-grid">
            <AchievementPictureCard v-for="{ badge, status, mobileOnly } in cards" :key="badge.key" :art="badge.art"
                :name="t(badge.nameKey)" :description="t(badge.hintKey)" :status="status" :mobile-only="mobileOnly" />
        </div>
    </section>
</template>
