<script setup lang="ts">
// The five calibration questions (life stage → faith stage → goals → category → tags), each skippable, then the
// reader's year is built. The same steps and copy as the mobile CalibrationScreen; laid out like the onboarding dialog.
import { computed, reactive, ref, watch } from 'vue';
import { NButton, NModal, NSpin, useThemeVars } from 'naive-ui';
import { Icon } from '@iconify/vue';
import { useI18n } from 'vue-i18n';
import { useDevotionalPlanStore } from '../../../store/devotionalPlanStore';
import { useSettingStore } from '../../../store/settingStore';
import { localDate } from './plan';
import type { CalibrationOptions } from './planApi';
import { createVocabulary, vocabularyLanguage, type VocabularyField, type VocabularyLabels } from './vocabulary';
import labels from './vocabularyLabels.json';

const show = defineModel<boolean>('show', { required: true });

type Phase = 'loading' | 'optionsFailed' | 'asking' | 'building' | 'failed' | 'ready';
type Field = 'life_stages' | 'faith_stages' | 'goals' | 'categories' | 'topics';
interface Question {
    field: Field;
    vocabulary: VocabularyField;
    title: string;
    single?: boolean;
}

const questions: Question[] = [
    { field: 'life_stages', vocabulary: 'life_stages', title: 'devotionalCalibrationLifeStageTitle' },
    { field: 'faith_stages', vocabulary: 'faith_stages', title: 'devotionalCalibrationFaithStageTitle', single: true },
    { field: 'goals', vocabulary: 'goals', title: 'devotionalCalibrationGoalsTitle' },
    { field: 'categories', vocabulary: 'categories', title: 'devotionalCalibrationCategoriesTitle' },
    { field: 'topics', vocabulary: 'tags', title: 'devotionalCalibrationTopicsTitle' },
];

const { t, locale } = useI18n();
const theme = useThemeVars();
const planStore = useDevotionalPlanStore();
const settings = useSettingStore();
const vocabulary = createVocabulary(labels as VocabularyLabels);

const phase = ref<Phase>('loading');
const step = ref(0);
const options = ref<CalibrationOptions | null>(null);
const chosen = reactive<Record<Field, string[]>>({ life_stages: [], faith_stages: [], goals: [], categories: [], topics: [] });
const faithPreferNot = ref(false);
const standardFailed = ref(false);

const question = computed(() => questions[step.value]);
const last = computed(() => step.value === questions.length - 1);
const colors = computed(() => ({
    '--calibrate-accent': theme.value.primaryColor,
    '--calibrate-border': theme.value.borderColor,
    '--calibrate-muted': theme.value.textColor3,
    '--calibrate-tint': `color-mix(in srgb, ${theme.value.primaryColor} 10%, transparent)`,
}));

const choices = computed(() => {
    const all = options.value;
    if (!all) return [];
    const slugs: Record<Field, string[]> = {
        life_stages: all.lifeStages,
        faith_stages: all.faithStages,
        goals: all.goals,
        categories: all.categories,
        topics: all.topics,
    };
    return vocabulary
        .ordered(question.value.vocabulary, slugs[question.value.field])
        .map((slug) => ({ slug, label: vocabulary.label(question.value.vocabulary, slug, locale.value) }));
});

function reset() {
    step.value = 0;
    standardFailed.value = false;
    faithPreferNot.value = false;
    for (const field of Object.keys(chosen) as Field[]) chosen[field] = [];
}

async function loadOptions() {
    phase.value = 'loading';
    try {
        options.value = await planStore.loadOptions(vocabularyLanguage(locale.value));
        phase.value = 'asking';
    } catch {
        phase.value = 'optionsFailed';
    }
}

watch(show, (open) => {
    if (!open) return;
    reset();
    void loadOptions();
}, { immediate: true });

function toggle(slug: string) {
    const field = question.value.field;
    const list = chosen[field];
    if (question.value.single) {
        faithPreferNot.value = false;
        chosen[field] = list.includes(slug) ? [] : [slug];
    } else {
        chosen[field] = list.includes(slug) ? list.filter((value) => value !== slug) : [...list, slug];
    }
}

function preferNot() {
    chosen.faith_stages = [];
    faithPreferNot.value = !faithPreferNot.value;
}

function next() {
    if (last.value) void build();
    else step.value++;
}

function skip() {
    chosen[question.value.field] = [];
    if (question.value.single) faithPreferNot.value = false;
    next();
}

function back() {
    if (step.value > 0) step.value--;
}

async function build() {
    phase.value = 'building';
    const built = await planStore.calibrate({
        languageCode: options.value?.languageCode ?? 'en',
        startDate: localDate(new Date()),
        lifeStages: [...chosen.life_stages],
        faithStage: chosen.faith_stages[0] ?? null,
        goals: [...chosen.goals],
        categories: [...chosen.categories],
        topics: [...chosen.topics],
        includeDeuterocanonical: Boolean(settings.showDeuterocanonical),
    });
    phase.value = built ? 'ready' : 'failed';
}

async function useStandard() {
    if (await planStore.useStandard()) show.value = false;
    else standardFailed.value = true;
}

const signedIn = computed(() => planStore.plan?.owner?.startsWith('user_') ?? false);
</script>

<template>
    <NModal v-model:show="show" preset="card" :bordered="false" :title="t('devotionalCalibrate')"
        class="calibration-dialog" :style="colors" :content-style="{ padding: '0' }">
        <div class="calibrate-shell">
            <div v-if="phase === 'loading' || phase === 'building'" class="calibrate-center">
                <NSpin size="medium" />
                <p v-if="phase === 'building'" class="calibrate-muted">{{ t('devotionalCalibrationBuilding') }}</p>
            </div>

            <div v-else-if="phase === 'optionsFailed' || phase === 'failed'" class="calibrate-center" role="alert">
                <Icon icon="mdi:wifi-off" class="calibrate-problem-icon" />
                <p class="calibrate-muted">
                    {{ t(phase === 'failed' ? 'devotionalCalibrationFailed' : 'devotionalCalibrationOptionsFailed') }}
                </p>
                <div class="calibrate-row">
                    <NButton v-if="phase === 'failed'" quaternary @click="phase = 'asking'">{{ t('Back') }}</NButton>
                    <NButton type="primary" @click="phase === 'failed' ? build() : loadOptions()">
                        {{ t('devotionalCalibrationRetry') }}
                    </NButton>
                </div>
            </div>

            <div v-else-if="phase === 'ready'" class="calibrate-center">
                <div class="calibrate-ready-icon"><Icon icon="mdi:creation" /></div>
                <h2 class="calibrate-ready-title">{{ t('devotionalCalibrationReady') }}</h2>
                <p class="calibrate-muted">
                    {{ t('devotionalCalibrationMatched', { count: planStore.plan?.matchedDays ?? 0 }, planStore.plan?.matchedDays ?? 0) }}
                </p>
                <p v-if="signedIn" class="calibrate-muted">{{ t('devotionalCalibrationEveryDevice') }}</p>
                <NButton type="primary" @click="show = false">{{ t('devotionalCalibrationStartReading') }}</NButton>
            </div>

            <template v-else>
                <div class="calibrate-body">
                    <div v-if="step === 0 && planStore.isPersonal" class="calibrate-current">
                        <p>{{ t('devotionalCalibrationCurrent') }}</p>
                        <button type="button" class="calibrate-link" @click="useStandard">
                            <Icon icon="mdi:restore" />{{ t('devotionalCalibrationUseStandard') }}
                        </button>
                        <p v-if="standardFailed" class="calibrate-error" role="alert">{{ t('devotionalCalibrationStandardFailed') }}</p>
                    </div>
                    <div class="calibrate-counter">{{ t('devotionalCalibrationStep', { step: step + 1, total: questions.length }) }}</div>
                    <div class="calibrate-progress" aria-hidden="true">
                        <span v-for="(_, index) in questions" :key="index" :class="{ done: index <= step }" />
                    </div>
                    <h2 class="calibrate-title">{{ t(question.title) }}</h2>
                    <p class="calibrate-muted">
                        {{ t(question.single ? 'devotionalCalibrationChooseOne' : 'devotionalCalibrationChooseAny') }}
                    </p>
                    <p v-if="planStore.contentInEnglishOnly" class="calibrate-note">
                        <Icon icon="mdi:translate" />{{ t('devotionalCalibrationEnglishOnly') }}
                    </p>
                    <div class="calibrate-choices" role="group" :aria-label="t(question.title)">
                        <NButton v-for="choice in choices" :key="choice.slug" round
                            :type="chosen[question.field].includes(choice.slug) ? 'primary' : 'default'"
                            :aria-pressed="chosen[question.field].includes(choice.slug)" @click="toggle(choice.slug)">
                            <template v-if="chosen[question.field].includes(choice.slug)" #icon><Icon icon="mdi:check" /></template>
                            {{ choice.label }}
                        </NButton>
                        <NButton v-if="question.single" round :type="faithPreferNot ? 'primary' : 'default'"
                            :aria-pressed="faithPreferNot" @click="preferNot">
                            {{ t('devotionalCalibrationPreferNot') }}
                        </NButton>
                    </div>
                </div>
                <footer class="calibrate-footer">
                    <NButton v-if="step > 0" quaternary @click="back">
                        <template #icon><Icon icon="mdi:chevron-left" /></template>{{ t('Back') }}
                    </NButton>
                    <span v-else />
                    <div class="calibrate-row">
                        <NButton quaternary @click="skip">{{ t('devotionalCalibrationSkip') }}</NButton>
                        <NButton type="primary" @click="next">
                            {{ last ? t('devotionalCalibrationBuild') : t('Next') }}
                        </NButton>
                    </div>
                </footer>
            </template>
        </div>
    </NModal>
</template>

<style src="./calibration-dialog.css" />
