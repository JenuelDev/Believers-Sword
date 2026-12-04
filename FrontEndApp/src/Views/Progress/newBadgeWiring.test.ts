import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const app = readFileSync(new URL('../../App.vue', import.meta.url), 'utf8');
const page = readFileSync(new URL('./StreakProgress.vue', import.meta.url), 'utf8');
const mounted = app.match(/onMounted\(async \(\) => \{([\s\S]*?)\n\}\);/)?.[1] ?? '';
const unmount = app.match(/onBeforeUnmount\(\(\) => \{([\s\S]*?)\n\}\);/)?.[1] ?? '';

test('the sidebar shows the Achievements dot while a badge is unseen', () => {
    const dot = app.match(/function dotForKey\(key: string\): boolean \{([\s\S]*?)\n\}/)?.[1] ?? '';
    assert.match(dot, /if \(key === '\/progress'\) return inbox\.hasUnseen;/);
});

test('only the main window starts the seen and inbox stores, with their refresh listeners', () => {
    assert.match(mounted, /seenBadges\.start\(\);/);
    assert.match(mounted, /inbox\.start\(\);/);
    assert.ok(mounted.indexOf('if (startsAsPopup)') < mounted.indexOf('inbox.start()'), 'after the popup return');
    for (const listener of [
        "addEventListener('focus', seenBadges.refresh)",
        "addEventListener('online', seenBadges.refresh)",
        "addEventListener('storage', seenBadges.refreshStorage)",
        "addEventListener('focus', inbox.refreshCounts)",
        "addEventListener('online', inbox.refreshCounts)",
        "addEventListener('highlights-refreshed', inbox.refreshCounts)",
    ]) {
        assert.ok(mounted.includes(listener), listener);
        assert.ok(unmount.includes(listener.replace('add', 'remove')), `removes ${listener}`);
    }
    assert.match(mounted, /seenBadges\.retry\(\);/);
});

test('Achievements opens the dialog with a snapshot, never on a mission detail, a badge detail or a popup', () => {
    assert.match(page, /canCelebrate\(\{[\s\S]*?missionOpen: !!route\.query\.mission[\s\S]*?popup: isPopupHash\(window\.location\.hash\)[\s\S]*?showing: celebration\.value !== null \|\| selectedBadge\.value !== null[\s\S]*?\}\)/);
    assert.match(page, /celebration\.value = \{ badges: snapshotUnseen\(inbox\.unseen\), owner: inbox\.owner \};/);
    assert.match(page, /<NewBadgeDialog :badges="celebration\?\.badges \?\? \[\]" @close="closeCelebration" \/>/);
});

test('closing marks the snapshot seen for the owner it was shown to', () => {
    const close = page.match(/function closeCelebration\(\) \{([\s\S]*?)\n\}/)?.[1] ?? '';
    assert.match(close, /inbox\.markSeen\(shown\.badges, shown\.owner\)/);
    assert.match(close, /celebration\.value = null;/);
});
