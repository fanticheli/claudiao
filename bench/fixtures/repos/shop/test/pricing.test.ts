import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lineTotal } from '../src/catalog/pricing.ts';

const book = { sku: 'book', name: 'Book', priceCents: 1000, weightKg: 0.3 };

test('a line costs the unit price times the quantity', () => {
  assert.equal(lineTotal(book, 3), 3000);
});

test('ten or more units get the bulk discount', () => {
  assert.equal(lineTotal(book, 10), 9500);
});
