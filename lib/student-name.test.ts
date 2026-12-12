import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  normalizeFullName,
  normalizeFullNameOrNickname,
  normalizeNickname,
} from './student-name';

test('uppercases nicknames while preserving possessive and sibling suffix casing', () => {
  assert.equal(normalizeNickname("aLeNa's bROtHeR"), "ALENA's Brother");
  assert.equal(normalizeNickname('mIkE sIsTeR'), 'MIKE Sister');
  assert.equal(normalizeNickname('brotherhood'), 'BROTHERHOOD');
});

test('converts full names to name-style capitalization', () => {
  assert.equal(normalizeFullName('jOHN dOE'), 'John Doe');
  assert.equal(normalizeFullName("mArY-jAnE o'NeIl"), "Mary-Jane O'Neil");
  assert.equal(normalizeFullName("jOHN'S dOE"), "John's Doe");
  assert.equal(normalizeFullName('jOHN’S dOE'), 'John’s Doe');
  assert.equal(normalizeFullName('j. r. sMITh'), 'J. R. Smith');
});

test('treats missing full names as empty strings', () => {
  assert.equal(normalizeFullName(null), '');
  assert.equal(normalizeFullName(undefined), '');
});

test('uses the nickname as the full name only when full name is blank', () => {
  assert.equal(normalizeFullNameOrNickname('', 'jOHN dOE'), 'John Doe');
  assert.equal(normalizeFullNameOrNickname('  jANE dOE ', 'nickname'), 'Jane Doe');
  assert.equal(normalizeFullNameOrNickname('', ''), null);
});
