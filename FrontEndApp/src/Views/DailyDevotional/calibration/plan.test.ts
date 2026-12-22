import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localDate, planDayIndex, planFromApi, requestFromPlan } from './plan.ts';
import { requestBody } from './planApi.ts';

test('day 1 on the start date, whatever the time', () => {
    assert.equal(planDayIndex('2027-01-01', new Date(2027, 0, 1, 23, 59), 365), 0);
});

test('day 365 on the last day of the year', () => {
    assert.equal(planDayIndex('2027-01-01', new Date(2027, 11, 31), 365), 364);
});

test('day 1 again after day 365', () => {
    assert.equal(planDayIndex('2027-01-01', new Date(2028, 0, 1, 0, 1), 365), 0);
});

test('day 1 before the start date', () => {
    assert.equal(planDayIndex('2027-01-01', new Date(2026, 11, 31), 365), 0);
});

test('a short year loops at its own length', () => {
    assert.equal(planDayIndex('2027-01-01', new Date(2027, 9, 28), 300), 0);
});

test('daylight saving changes do not skip a day', () => {
    assert.equal(planDayIndex('2027-03-01', new Date(2027, 3, 1), 365), 31);
});

test('local dates are YYYY-MM-DD', () => {
    assert.equal(localDate(new Date(2027, 0, 5, 23, 30)), '2027-01-05');
});

const apiPlan = {
    meta: {
        language_code: 'en',
        start_date: '2027-01-01',
        answers: { life_stages: ['parent'], faith_stage: 'growing' },
        matched_days: 1,
    },
    devotionals: [
        { id: 3, day_number: 1, title: 'Three', pause: '', listen: '', think: '', pray: '', go_action: '', verses: ['John:3:16'], personalized_match: true },
        { id: 1, day_number: 2, title: 'One', pause: '', listen: '', think: '', pray: '', go_action: '', verses: [], personalized_match: false },
    ],
};

test('reads the API plan', () => {
    const plan = planFromApi(apiPlan, 'user_7');
    assert.equal(plan.languageCode, 'en');
    assert.equal(plan.startDate, '2027-01-01');
    assert.deepEqual(plan.answers.life_stages, ['parent']);
    assert.deepEqual(plan.readings.map((reading) => reading.id), [3, 1]);
    assert.equal(plan.matchedDays, 1);
    assert.equal(plan.owner, 'user_7');
});

test('the request body matches the mobile app', () => {
    assert.deepEqual(
        requestBody({
            languageCode: 'en',
            startDate: '2027-01-05',
            lifeStages: ['parent'],
            faithStage: 'growing',
            goals: ['forgive'],
            categories: ['hope'],
            topics: ['grief'],
            includeDeuterocanonical: false,
        }, [3, 1, 2]),
        {
            language_code: 'en',
            start_date: '2027-01-05',
            answers: {
                life_stages: ['parent'],
                faith_stage: 'growing',
                goals: ['forgive'],
                categories: ['hope'],
                topics: ['grief'],
                include_deuterocanonical: false,
            },
            entry_ids: [3, 1, 2],
        },
    );
});

test('a skipped faith stage and no device year are left out', () => {
    const body = requestBody({
        languageCode: 'en',
        startDate: '2027-01-05',
        lifeStages: [],
        faithStage: null,
        goals: [],
        categories: [],
        topics: [],
        includeDeuterocanonical: false,
    });
    assert.equal('entry_ids' in body, false);
    assert.equal('faith_stage' in body.answers, false);
});

test('a plan gives back the request it was built from', () => {
    const request = requestFromPlan(planFromApi(apiPlan, 'guest'));
    assert.equal(request.startDate, '2027-01-01');
    assert.deepEqual(request.lifeStages, ['parent']);
    assert.equal(request.faithStage, 'growing');
    assert.deepEqual(request.goals, []);
});
