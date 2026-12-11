import { test } from 'node:test';
import assert from 'node:assert/strict';
import { realChanges, sameFieldValue } from '../models/shared/content.js';

// What the form sends back for a record the contributor did not touch.
const stored = { consentType: 'Individual Consent', consentDate: '2026-12-11T00:00:00.000Z', permissionType: ['Educational'] };
const fromForm = { permissionType: ['Educational'], consentDate: '2026-12-11', consentType: 'Individual Consent', digitalSignature: '' };

test('form quirks are not changes', () => {
  assert.ok(sameFieldValue('dateOfRecording', undefined, ''));
  assert.ok(sameFieldValue('keywords', undefined, []));
  assert.ok(sameFieldValue('consent', stored, fromForm));
});

test('stray spaces and line endings are not changes', () => {
  assert.ok(sameFieldValue('description', 'nil data', 'nil data '));
  assert.ok(sameFieldValue('description', 'one\ntwo', 'one\r\ntwo\r\n'));
  assert.ok(sameFieldValue('culturalSignificance', undefined, '   '));
  assert.ok(sameFieldValue('consent', stored, { ...fromForm, consentType: 'Individual Consent ' }));
});

test('real edits are still changes', () => {
  assert.ok(!sameFieldValue('description', 'nil data', 'nildata'));
  assert.ok(!sameFieldValue('title', 'Folk Dance', 'Folk Dance for Apatani'));
  assert.ok(!sameFieldValue('dateOfRecording', undefined, '2026-12-11'));
  assert.ok(!sameFieldValue('culturalSignificance', 'Sung at harvest', ''));
  assert.ok(!sameFieldValue('consent', stored, { ...fromForm, consentDate: '2026-12-12' }));
  assert.ok(!sameFieldValue('consent', stored, { ...fromForm, permissionType: ['Research'] }));
  assert.ok(!sameFieldValue('contentFile', 'https://x.test/a.mp3', 'https://x.test/b.mp3'));
});

test('older records lose only their false entries', () => {
  const changes = [
    { fieldName: 'title', oldValue: 'Folk Dance', newValue: 'Folk Dance for Apatani' },
    { fieldName: 'dateOfRecording', newValue: '' },
    { fieldName: 'consent', oldValue: stored, newValue: fromForm },
  ];
  assert.deepEqual(realChanges(changes).map((c) => c.fieldName), ['title']);
});
