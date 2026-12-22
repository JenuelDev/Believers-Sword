import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createVocabulary, humanizeSlug, vocabularyLanguage } from './vocabulary.ts';

const here = new URL('.', import.meta.url);
const raw = readFileSync(new URL('vocabularyLabels.json', here), 'utf8');
const vocabulary = createVocabulary(JSON.parse(raw));

test('labels follow the interface language', () => {
    assert.equal(vocabulary.label('faith_stages', 'exploring', 'English'), 'Exploring faith');
    assert.equal(vocabulary.label('faith_stages', 'new', 'English'), 'New believer');
    assert.equal(vocabulary.label('life_stages', 'parent', 'Korean'), '부모');
    assert.equal(vocabulary.label('goals', 'trust-god', 'Portuguese'), 'Confiar em Deus');
    assert.equal(vocabulary.label('life_stages', 'student', 'Filipino'), 'Estudyante');
});

test('other interface languages read English', () => {
    assert.equal(vocabularyLanguage('Spanish'), 'en');
    assert.equal(vocabulary.label('tags', 'work-stress', 'Spanish'), 'Work stress');
});

test('an unknown slug is humanized', () => {
    assert.equal(vocabulary.label('tags', 'new-city-move', 'Korean'), 'New city move');
    assert.equal(humanizeSlug('grief'), 'Grief');
});

test('options keep the label file order', () => {
    assert.deepEqual(vocabulary.ordered('faith_stages', ['new', 'mature', 'exploring', 'growing']), [
        'exploring',
        'new',
        'growing',
        'mature',
    ]);
    assert.deepEqual(vocabulary.ordered('tags', ['zzz-new', 'grief', 'attention']), ['attention', 'grief', 'zzz-new']);
});

test('the labels are the same file as the mobile app', (context) => {
    const mobile = 'D:/Projects/Personal/Believers Sword App/assets/devotional/vocabulary_labels.json';
    if (!existsSync(mobile)) {
        context.skip('the mobile repo is not next to this one');
        return;
    }
    assert.equal(raw, readFileSync(mobile, 'utf8'));
});
