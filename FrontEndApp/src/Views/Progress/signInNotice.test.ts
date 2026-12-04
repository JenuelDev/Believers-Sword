import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// The guest notice ("Sign in to save your badges…") is a button that opens the Login page.
test('the sign-in notice is a button that opens the Login page', () => {
    const page = readFileSync(new URL('./StreakProgress.vue', import.meta.url), 'utf8');
    const notice = page.match(/<(\w+)\s[^>]*v-if="achievementStore\.isGuest[^"]*"[^>]*>[\s\S]*?<\/\1>/)?.[0] ?? '';
    assert.match(notice, /achievementSignInToSave/);
    assert.match(notice, /^<button[^>]*type="button"/);
    assert.match(notice, /@click="[^"]*name: 'Login'/);
});
