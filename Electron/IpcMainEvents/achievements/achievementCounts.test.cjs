const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const ts = require('typescript');
const knex = require('knex');

let db;
let counts;
beforeEach(async () => {
    db = knex({ client: 'sqlite3', useNullAsDefault: true, connection: { filename: ':memory:' } });
    // Desktop drops the unique constraint on `key`, so one verse can end up with more than one row.
    for (const name of ['highlights', 'bookmarks', 'clip_notes']) {
        await db.schema.createTable(name, (t) => {
            t.increments('id'); t.string('key'); t.string('content');
        });
    }
    await db.schema.createTable('notes', (t) => {
        t.increments('id'); t.string('note_id'); t.string('title');
    });
    const handlers = new Map();
    const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, 'achievementCounts.ts'), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText;
    const module = { exports: {} };
    const dependencies = {
        electron: { ipcMain: { handle: (name, fn) => handlers.set(name, fn) } },
        '../../DataBase/DataBase': { StoreDB: db },
    };
    new Function('require', 'module', 'exports', code)((name) => dependencies[name], module, module.exports);
    module.exports.default();
    counts = () => handlers.get('countAchievementData')();
});
afterEach(async () => db.destroy());

test('counts every Milestones source, each verse once', async () => {
    assert.deepEqual(await counts(), { highlights: 0, notes: 0, clipNotes: 0, bookmarks: 0 });
    await db('highlights').insert([{ key: '1_1_1', content: 'a' }, { key: '1_1_1', content: 'b' }]);
    await db('bookmarks').insert([{ key: '1_1_1' }, { key: '1_1_1' }, { key: '1_1_2' }]);
    await db('clip_notes').insert([{ key: '1_1_1', content: 'x' }]);
    await db('notes').insert([{ note_id: 'a', title: 'A' }, { note_id: 'b', title: 'B' }]);
    assert.deepEqual(await counts(), { highlights: 1, notes: 2, clipNotes: 1, bookmarks: 2 });

    await db('bookmarks').where({ key: '1_1_2' }).del();
    assert.equal((await counts()).bookmarks, 1);
});
