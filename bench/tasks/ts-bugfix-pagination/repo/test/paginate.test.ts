import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paginate } from '../src/paginate.ts';

test('keeps the page size', () => {
  assert.equal(paginate([1, 2, 3, 4, 5, 6], 1, 3).items.length, 3);
});
