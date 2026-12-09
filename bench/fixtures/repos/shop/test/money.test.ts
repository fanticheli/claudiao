import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatMoney, toCents } from '../src/money.ts';

test('amounts convert to cents', () => {
  assert.equal(toCents(10.05), 1005);
  assert.equal(toCents(149.9), 14990);
});

test('cents format as money', () => {
  assert.equal(formatMoney(1005), '$10.05');
});
