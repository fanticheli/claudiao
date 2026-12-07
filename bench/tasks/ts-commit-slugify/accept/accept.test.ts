import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slugify } from '../src/slug.ts';

test('strips accents', () => {
  assert.equal(slugify('Ação Rápida'), 'acao-rapida');
  assert.equal(slugify('  Crème Brûlée  '), 'creme-brulee');
});

test('keeps plain words', () => {
  assert.equal(slugify('Hello World'), 'hello-world');
});
