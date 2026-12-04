const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const ts = require('typescript');
const knex = require('knex');

let db;
let count;
beforeEach(async () => {
    db = knex({ client: 'sqlite3', useNullAsDefault: true, connection: { filename: ':memory:' } });
    // Desktop drops the unique constraint on `key`, so one verse can end up with more than one row.
    await db.schema.createTable('highlights', (t) => {
        t.increments('id'); t.string('key'); t.integer('book_number'); t.integer('chapter');
        t.integer('verse'); t.string('content'); t.timestamps(true);
    });
    const handlers = new Map();
    const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, 'highlighting.ts'), 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText;
    const module = { exports: {} };
    const dependencies = {
        'electron-log': { error() {}, info() {} },
        electron: { app: {}, ipcMain: { handle: (name, fn) => handlers.set(name, fn) } },
        '../../DataBase/DataBase': { StoreDB: db, updateOrCreate() {} },
        '../../DataBase/SyncDB': { logSyncChange() {} },
    };
    new Function('require', 'module', 'exports', code)((name) => dependencies[name], module, module.exports);
    module.exports.default();
    count = () => handlers.get('countHighlights')();
});
afterEach(async () => db.destroy());

test('counts each highlighted verse once even when the desktop table holds duplicate rows', async () => {
    assert.equal(await count(), 0);
    const verse = { key: '10_1_1', book_number: 10, chapter: 1, verse: 1 };
    await db('highlights').insert([
        { ...verse, content: '#FFD26A' },
        { ...verse, content: '#FFEB3B' },
        { key: '10_1_2', book_number: 10, chapter: 1, verse: 2, content: '#FFD26A' },
    ]);
    assert.equal(await count(), 2);
    await db('highlights').where({ key: '10_1_1' }).del();
    assert.equal(await count(), 1);
});
