import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../../', import.meta.url));
const vueFiles = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : vueFiles(path);
    return entry.name.endsWith('.vue') ? [path] : [];
});

// "A New Look" is earned when the user picks an appearance; a picker that calls the theme store
// straight from its template skips the handler that records it.
test('appearance pickers go through a handler that records the Discover badge', () => {
    const direct = vueFiles(src)
        .filter((file) => /@click="[^"]*applyAppearanceTheme\(/.test(readFileSync(file, 'utf8')))
        .map((file) => relative(src, file));
    assert.deepEqual(direct, []);
});
