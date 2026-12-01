const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { copyFile, mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const knex = require('knex');
const { BibleQuestionLibrary } = require('../../dist/Grow/bibleQuestionLibrary.js');
const { bibleQuestionPage } = require('../../dist/Grow/bibleQuestionsQueries.js');

const bundled = path.resolve(__dirname, '../../contents/grow/questions/questions.db');

function release(version, bytes) {
    return {
        schema_version: 3,
        version,
        size: bytes.length,
        sha256: createHash('sha256').update(bytes).digest('hex'),
    };
}

async function snapshot(directory, version) {
    const source = path.join(directory, 'export.db');
    await copyFile(bundled, source);
    const db = knex({ client: 'sqlite3', useNullAsDefault: true, connection: { filename: source } });
    try {
        await db('metadata').where('key', 'content_version').update({ value: version });
        const first = await db('questions').min('id as id').first();
        await db('questions').where('id', first.id).update({ question: 'A newly published question?' });
    } finally {
        await db.destroy();
    }
    return readFile(source);
}

test('install verifies downloads and reopens the most recent usable offline library', async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'bible-questions-'));
    const downloads = path.join(directory, 'offline');
    const library = new BibleQuestionLibrary(bundled, downloads);
    try {
        const initial = await library.version();
        const previous = initial + 1;
        const latest = initial + 2;
        const previousBytes = await snapshot(directory, previous);
        await assert.rejects(library.install({ ...release(previous, previousBytes), sha256: '0'.repeat(64) }, previousBytes), /verify/);
        await assert.rejects(library.install(release(latest, previousBytes), previousBytes), /version/);
        assert.equal(await library.version(), initial);

        assert.equal(await library.install(release(previous, previousBytes), previousBytes), previous);
        assert.equal(await library.read(async db => (await bibleQuestionPage(db, { search: 'newly published' })).total), 1);
        const latestBytes = await snapshot(directory, latest);
        assert.equal(await library.install(release(latest, latestBytes), latestBytes), latest);
        await library.close();
        assert.equal(await library.version(), latest);
        await library.close();

        await writeFile(path.join(downloads, `${latest}.db`), 'damaged');
        assert.equal(await library.version(), previous);
        assert.equal(await library.install(release(latest, latestBytes), latestBytes), latest);
    } finally {
        await library.close();
        await rm(directory, { recursive: true, force: true });
    }
});
