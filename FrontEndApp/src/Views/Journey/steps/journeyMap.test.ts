import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mapPlaces, mapRoute, mapsUrl, projectPlaces, routeLeg } from './journeyMap.ts';

test('keeps only places with numeric in-range coordinates, numbered in order', () => {
    const places = mapPlaces({
        places: [
            { name: ' Ur ', lat: 30.96, lng: 46.1, ref: '{{1:11:31}}' },
            { name: 'Nowhere', lat: null, lng: 3 },
            { name: 'Bad', lat: 95, lng: 3 },
            'junk',
            { name: 'Haran', lat: '36.87', lng: '39.03' },
            { name: 'Empty', lat: '', lng: 1 },
        ],
    });
    assert.deepEqual(places.map((p) => [p.index, p.place.number, p.place.name]), [[0, 1, 'Ur'], [4, 2, 'Haran']]);
    assert.equal(places[1].place.lat, 36.87);
    assert.equal(places[1].place.ref, '');
    assert.deepEqual(mapPlaces({}), []);
    assert.deepEqual(mapPlaces(null), []);
});

test('route maps payload indexes to valid positions and needs at least two', () => {
    const places = mapPlaces({ places: [{ lat: 1, lng: 1 }, { lat: 'x', lng: 1 }, { lat: 2, lng: 2 }] });
    assert.deepEqual(mapRoute({ route: [0, 1, 2] }, places), [0, 1]);
    assert.deepEqual(mapRoute({ route: [0, 1] }, places), []);
    assert.deepEqual(mapRoute({ route: null }, places), []);
    assert.deepEqual(mapRoute({ route: ['2', 0, 9] }, places), [1, 0]);
});

test('maps link uses lat,lng', () => {
    assert.equal(mapsUrl({ lat: 31.5, lng: 35.1 }), 'https://www.google.com/maps/search/?api=1&query=31.5,35.1');
});

test('a single place is centred and two places use equal scale', () => {
    assert.deepEqual(projectPlaces([{ lat: 31, lng: 35 }], 400, 300, 36), [{ x: 200, y: 150 }]);
    const [a, b] = projectPlaces([{ lat: 0, lng: 0 }, { lat: 0, lng: 10 }], 400, 300, 36);
    assert.equal(a.y, 150);
    assert.equal(b.y, 150);
    assert.ok(Math.abs(a.x - 36) < 1e-9 && Math.abs(b.x - 364) < 1e-9);
    const [n, s] = projectPlaces([{ lat: 10, lng: 0 }, { lat: 0, lng: 0 }], 400, 300, 36);
    assert.ok(n.y < s.y, 'north is up');
    assert.deepEqual(projectPlaces([], 400, 300, 36), []);
});

test('route legs skip touching pins and end with an arrow', () => {
    assert.equal(routeLeg({ x: 0, y: 0 }, { x: 20, y: 0 }, 13), null);
    const leg = routeLeg({ x: 0, y: 0 }, { x: 100, y: 0 }, 13);
    assert.ok(leg);
    assert.deepEqual(leg.start, { x: 15, y: 0 });
    assert.deepEqual(leg.end, { x: 83, y: 0 });
    assert.equal(leg.arrow.length, 3);
});
