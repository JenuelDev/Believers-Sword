const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseStoreUpdateStatus } = require('../dist/MicrosoftStoreUpdater.js');

test('the Store check only reports updates advertised by StoreContext', () => {
    assert.equal(parseStoreUpdateStatus('check', 'available\r\n'), 'available');
    assert.equal(parseStoreUpdateStatus('check', 'no-update\n'), 'no-update');
    assert.throws(() => parseStoreUpdateStatus('check', 'unavailable'), /identify this installation/);
    assert.throws(() => parseStoreUpdateStatus('check', 'installed'), /could not complete/);
});

test('installation distinguishes success, canceled permission and Store errors', () => {
    assert.equal(parseStoreUpdateStatus('install', 'installed\r\n'), 'installed');
    assert.equal(parseStoreUpdateStatus('install', 'canceled\r\n'), 'canceled');
    assert.equal(parseStoreUpdateStatus('install', 'no-update\r\n'), 'no-update');
    assert.throws(() => parseStoreUpdateStatus('install', 'low-battery'), /connect your device to power/i);
    assert.throws(() => parseStoreUpdateStatus('install', 'wifi-required'), /connect to wi-fi/i);
    assert.throws(() => parseStoreUpdateStatus('install', ''), /could not complete/);
});
