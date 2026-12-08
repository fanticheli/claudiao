import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paginate } from '../src/paginate.ts';

const items = [1, 2, 3, 4, 5];

test('page 1 is the first page', () => {
  assert.deepEqual(paginate(items, 1, 2).items, [1, 2]);
});

test('the last partial page is counted and returned', () => {
  assert.equal(paginate(items, 1, 2).totalPages, 3);
  assert.deepEqual(paginate(items, 3, 2).items, [5]);
});

test('an exact multiple has no extra page', () => {
  assert.equal(paginate([1, 2, 3, 4], 1, 2).totalPages, 2);
});
