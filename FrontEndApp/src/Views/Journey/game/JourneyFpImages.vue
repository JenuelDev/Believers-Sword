<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useJourneyStore } from '../../../store/journeyStore';
import type { JourneyImageRef } from '../core/models';

// The 4 pictures of an fp question in a 2x2 grid. A picture that wasn't downloaded or fails to
// load shows a placeholder.
const props = defineProps<{ images: JourneyImageRef[] }>();
const { t } = useI18n();
const journey = useJourneyStore();

const failed = ref<Set<number>>(new Set());
const sources = computed(() => [0, 1, 2, 3].map((i) => {
    const image = props.images[i];
    return image ? journey.image(image) : null;
}));

function onError(index: number) {
    failed.value = new Set([...failed.value, index]);
}
</script>

<template>
    <div class="fp-images">
        <div v-for="(src, index) in sources" :key="index" class="fp-image">
            <img
                v-if="src && !failed.has(index)"
                :src="src"
                :alt="`${index + 1}`"
                draggable="false"
                @error="onError(index)"
            />
            <div v-else class="fp-image-missing">
                <span class="fp-image-missing-icon" aria-hidden="true">&#128444;</span>
                <span>{{ t('journeyImageMissing') }}</span>
            </div>
        </div>
    </div>
</template>

<style scoped>
.fp-images {
    display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px;
    width: 100%; max-width: 360px; margin: 0 auto;
}
.fp-image { aspect-ratio: 1; border-radius: 12px; overflow: hidden; background: var(--theme-bg-soft); }
.fp-image img { width: 100%; height: 100%; object-fit: cover; display: block; user-select: none; }
.fp-image-missing {
    width: 100%; height: 100%; padding: 8px; display: flex; flex-direction: column; align-items: center;
    justify-content: center; gap: 6px; text-align: center; font-size: 0.75rem; color: var(--theme-text-soft);
}
.fp-image-missing-icon { font-size: 1.6rem; opacity: 0.6; }
</style>
