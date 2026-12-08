import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateTotal } from '../src/pricing.ts';

test('charges tax and standard shipping', () => {
  assert.equal(calculateTotal({ items: [{ price: 10, quantity: 1, category: 'other' }], country: 'US', express: false }), 20.8);
});
