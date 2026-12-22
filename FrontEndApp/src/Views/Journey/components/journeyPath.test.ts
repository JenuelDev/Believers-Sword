import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kindLabelKey, nodeSize, PATH_HALO, PATH_LANE, PATH_NEXT_NODE, PATH_NODE, PATH_ROW, PATH_TOP, pillSide, stageLayout, stepAction, zigZag } from './journeyPath.ts';

test('waves within -1..1 and repeats every 4 nodes', () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5].map(zigZag), [0, 1, 0, -1, 0, 1]);
    assert.equal(zigZag(-1), -1);
});

test('names known kinds and falls back for unknown ones', () => {
    assert.equal(kindLabelKey('learn'), 'journeyKindLearn');
    assert.equal(kindLabelKey('review'), 'journeyKindReview');
    assert.equal(kindLabelKey('quiz'), 'journeyKindOther');
    assert.equal(kindLabelKey(''), 'journeyKindOther');
    assert.equal(kindLabelKey('constructor'), 'journeyKindOther');
});

test('the step button follows the step state', () => {
    assert.deepEqual(stepAction('locked'), { key: 'journeyStepLocked', disabled: true });
    assert.deepEqual(stepAction('done'), { key: 'journeyReplay', disabled: false });
    assert.deepEqual(stepAction('next'), { key: 'journeyStart', disabled: false });
    assert.deepEqual(stepAction('open'), { key: 'journeyStart', disabled: false });
});

test('lays out a stage with links and an end flag', () => {
    const layout = stageLayout(['done', 'done', 'next', 'locked'], false);
    assert.equal(layout.nodes.length, 4);
    assert.equal(layout.links.length, 4);
    assert.deepEqual(layout.links.map((l) => l.done), [true, false, false, false]);
    assert.equal(layout.nodes[0].x, PATH_LANE / 2);
    assert.ok(layout.nodes[1].x > PATH_LANE / 2 && layout.nodes[3].x < PATH_LANE / 2);
    assert.equal(layout.nodes[2].y - layout.nodes[1].y, PATH_ROW);
    assert.equal(layout.flag.state, 'locked');
    assert.ok(layout.height > layout.flag.y);
    assert.ok(layout.links[0].d.startsWith(`M ${PATH_LANE / 2} ${layout.nodes[0].y} C`));
});

test('the step to play keeps its halo inside the lane', () => {
    const layout = stageLayout(['next', 'locked'], false);
    assert.ok(layout.nodes[0].y >= PATH_NEXT_NODE / 2 + PATH_HALO);
    assert.ok(layout.height - layout.flag.y >= PATH_NODE / 2);
    assert.equal(layout.nodes[0].y, PATH_TOP);
});

test('links join smoothly: each node has one tangent', () => {
    const nums = (d: string) => d.replace(/[MC]/g, '').trim().split(/\s+/).map(Number);
    const links = stageLayout(['locked', 'locked', 'locked', 'locked'], false).links.map((l) => nums(l.d));
    for (let i = 0; i + 1 < links.length; i++) {
        const [, , , , c2x, c2y, tx, ty] = links[i];
        const [fx, fy, c1x, c1y] = links[i + 1];
        assert.equal(fx, tx);
        assert.equal(fy, ty);
        assert.ok(Math.abs((tx - c2x) - (c1x - fx)) < 0.02 && Math.abs((ty - c2y) - (c1y - fy)) < 0.02);
    }
});

test('the step to play is larger, and its pill goes where there is room', () => {
    assert.equal(nodeSize('next'), PATH_NEXT_NODE);
    assert.equal(nodeSize('locked'), PATH_NODE);
    assert.equal(pillSide(PATH_LANE / 2), 'right');
    assert.equal(pillSide(PATH_LANE / 2 + 60), 'left');
});

test('a done stage gets a green link to a green flag', () => {
    const layout = stageLayout(['done', 'done'], true);
    assert.equal(layout.flag.state, 'done');
    assert.deepEqual(layout.links.map((l) => l.done), [true, true]);
});
