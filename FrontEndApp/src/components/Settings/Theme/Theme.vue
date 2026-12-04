<script setup lang="ts">
import { NIcon, NButton } from 'naive-ui';
import { Moon, Sun } from '@vicons/carbon';
import { useThemeStore } from '../../../store/theme';
import { useAchievementStore } from '../../../store/achievementStore';

const themeStore = useThemeStore();
function applyAppearance(appearance: Parameters<typeof themeStore.applyAppearanceTheme>[0]) {
    useAchievementStore().record('appearance');
    themeStore.applyAppearanceTheme(appearance);
}
</script>

<template>
    <div>
        <div>
            <NIcon>
                <Moon v-if="themeStore.isDark" />
                <Sun v-else />
            </NIcon>
            {{ $t('themes') }}
        </div>
        <div class="mt-2 flex flex-wrap gap-1">
            <NButton
                v-for="appearance in themeStore.appearanceThemeOptions"
                :key="appearance.key"
                size="small"
                secondary
                :type="
                    themeStore.isDark === appearance.isDark &&
                    themeStore.backgroundTheme === appearance.backgroundTheme
                        ? 'primary'
                        : 'default'
                "
                @click="applyAppearance(appearance)"
            >
                {{ $t(appearance.label) }}
            </NButton>
        </div>
    </div>
</template>
