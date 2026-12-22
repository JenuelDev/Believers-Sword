import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isPlayable, parsePack, skipTestQuestions, type JourneyStage } from './models.ts';
import { chapterVerses, parseJourneyText } from './tokens.ts';
import { canPlayStep, currentStage, journeyDay, stepState, streakOf } from './rules.ts';
import { adopt, applySummary, diamondsOf, doneOf, emptyRecord, parseRecord, settle, toApi } from './progress.ts';
import { JourneyGameQueue, fpTiles } from './gameQueue.ts';

const q = (id: number, type = 'tf', payload: any = { statement: 'S', answer: true }) => ({ id, key: `q${id}`, type, payload });
const stage = (id: number): JourneyStage => ({
    id, key: `s${id}`, number: id, book_number: 10, title: `Stage ${id}`, summary: '', passages: [],
    steps: [
        { id: id * 100 + 1, key: 'l', kind: 'learn', title: '', passages: [], diamonds: 2, payload: {}, questions: [] },
        { id: id * 100 + 2, key: 'g', kind: 'game', title: '', passages: [], diamonds: 5, payload: {}, questions: [q(1), q(2)] },
        { id: id * 100 + 3, key: 'r', kind: 'review', title: '', passages: [], diamonds: 10, payload: {}, questions: [q(3)] },
    ],
});
const path = [stage(1), stage(2)];

test('steps are played in order, on the current stage only', () => {
    const done = { steps: new Set<number>(), stages: new Set<number>() };
    const current = currentStage(path, done.stages);
    assert.equal(current?.id, 1);
    assert.equal(canPlayStep(path[0], path[0].steps[0], current, done), true);
    assert.equal(canPlayStep(path[0], path[0].steps[1], current, done), false);
    assert.equal(canPlayStep(path[1], path[1].steps[0], current, done), false);
    done.steps.add(101);
    assert.equal(stepState(path[0], path[0].steps[0], current, done), 'done');
    assert.equal(stepState(path[0], path[0].steps[1], current, done), 'next');
    assert.equal(stepState(path[0], path[0].steps[2], current, done), 'locked');
});

test('the streak counts days ending today or yesterday', () => {
    assert.deepEqual(streakOf(['2026-12-15', '2026-12-16', '2026-12-17'], '2026-12-17'), { current: 3, best: 3, today_done: true });
    assert.deepEqual(streakOf(['2026-12-15', '2026-12-16'], '2026-12-17'), { current: 2, best: 2, today_done: false });
    assert.deepEqual(streakOf(['2026-12-10', '2026-12-16'], '2026-12-18'), { current: 0, best: 1, today_done: false });
    assert.equal(journeyDay(new Date(2026, 0, 5, 23, 0)), '2026-01-05');
});

test('the outbox counts as done; a stage is done when all its steps are', () => {
    const record = emptyRecord();
    record.outbox.push({ type: 'step', id: 101, request_id: 'a', day: '2026-12-17', credit: 2 });
    record.outbox.push({ type: 'skip_test', id: 2, request_id: 'b', day: '2026-12-17', credit: 17 });
    const done = doneOf(record, path);
    assert.ok(done.steps.has(101) && done.steps.has(203) && done.stages.has(2) && !done.stages.has(1));
    assert.equal(diamondsOf(record), 19);
    assert.deepEqual(toApi(record.outbox[0]), { type: 'step', id: 101, request_id: 'a', day: '2026-12-17' });
});

test('an accepted item stays done when the pull after it fails, and survives a reload', () => {
    const record = emptyRecord();
    const item = { type: 'step' as const, id: 101, request_id: 'a', day: '2026-12-17', credit: 2 };
    settle(record, item, []);
    settle(record, { type: 'skip_test', id: 2, request_id: 'b', day: '2026-12-17', credit: 17 }, [201, 202, 203]);
    const reloaded = parseRecord(JSON.stringify(record));
    const done = doneOf(reloaded, path);
    assert.ok(done.steps.has(101) && done.stages.has(2));
    assert.equal(diamondsOf(reloaded), 19);
});

test('the server summary replaces server state; a guest record is adopted once', () => {
    const record = emptyRecord();
    applySummary(record, { steps: [101, 102], stages: [{ stage_id: 1, via: 'play' }], diamonds: 40, streak: { current: 2, best: 5, today_done: true } });
    assert.deepEqual(record.server_steps, [101, 102]);
    assert.equal(record.server_stages['1'], 'play');
    assert.equal(record.server_streak.best, 5);
    assert.throws(() => applySummary(record, '<html>'));
    const guest = emptyRecord();
    guest.outbox.push({ type: 'step', id: 103, request_id: 'g', day: '2026-12-16', credit: 10 });
    guest.days.push('2026-12-16');
    adopt(record, guest);
    adopt(record, guest);
    assert.equal(record.outbox.length, 1);
    assert.deepEqual(record.days, ['2026-12-16']);
    assert.deepEqual(parseRecord('nonsense'), emptyRecord());
});

test('a missed question comes back; the score is right on the first try', () => {
    const queue = new JourneyGameQueue([q(1), q(2)]);
    queue.answer(false); queue.advance();
    assert.equal(queue.current?.id, 2);
    queue.answer(true); queue.advance();
    assert.equal(queue.isRetry, true);
    queue.answer(true); queue.advance();
    assert.equal(queue.isDone, true);
    assert.equal(queue.firstTryCorrect, 1);
    assert.equal(queue.total, 2);
});

test('the skip test ends on its first miss', () => {
    const queue = new JourneyGameQueue([q(1), q(2)], false);
    queue.answer(false);
    assert.equal(queue.failed, true);
    queue.advance();
    assert.equal(queue.isDone, false);
});

test('only usable questions are playable; the skip test takes game steps only', () => {
    assert.equal(isPlayable(q(1, 'qa', { question: 'Q', options: ['a', 'b'], answer: 1 })), true);
    assert.equal(isPlayable(q(1, 'qa', { question: 'Q', options: ['a', 'b'], answer: 2 })), false);
    assert.equal(isPlayable(q(1, 'qa', { question: 'Q', options: [], answer: 0 })), false);
    assert.equal(isPlayable(q(1, 'tf', { statement: 'S', answer: 'true' })), false);
    assert.equal(isPlayable(q(1, 'fp', { word: ' ', images: [{}, {}, {}, {}] })), false);
    assert.equal(isPlayable(q(1, 'fp', { word: 'ark', images: [{}, {}, {}, {}] })), true);
    assert.equal(isPlayable(q(1, 'sort', {})), false);
    assert.deepEqual(skipTestQuestions(path[0]).map((x) => x.id), [1, 2]);
});

test('fp tiles hold the word letters plus fillers', () => {
    const tiles = fpTiles('NOAH ARK', () => 0.3);
    assert.equal(tiles.length, 12);
    for (const letter of 'NOAHARK') assert.ok(tiles.includes(letter));
});

test('verse tokens parse; bad ones stay text', () => {
    const parts = parseJourneyText('Light {{10:1:3}} and {{10:1:3-5}} not {{x}}.');
    assert.deepEqual(parts.map((p) => p.ref && chapterVerses(p.ref)), [null, '1:3', null, '1:3-5', null, null, null]);
    assert.equal(parts[5].text, '{{x}}');
});

test('packs are checked', () => {
    assert.throws(() => parsePack({}));
    const pack = parsePack({ release_revision: 3, stages: [{ id: 1, steps: [{ id: 2, kind: 'learn', payload: { body: 'x' } }] }], next_after: null });
    assert.equal(pack.stages[0].steps[0].payload.body, 'x');
    assert.equal(pack.next_after, null);
});

test('settling takes the diamonds the server actually gave', () => {
    const record = emptyRecord();
    settle(record, { type: 'step', id: 101, request_id: 'a', day: '2026-12-17', credit: 10 }, [], 0);
    settle(record, { type: 'step', id: 102, request_id: 'b', day: '2026-12-17', credit: 5 }, []);
    assert.equal(record.server_diamonds, 5);
});
