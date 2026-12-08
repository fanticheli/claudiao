import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cartTotal } from '../src/cart.ts';

test('an empty cart costs nothing', () => {
  assert.equal(cartTotal([]), 0);
});

test('sums unit price times quantity', () => {
  assert.equal(cartTotal([{ sku: 'a', unitPrice: 10.5, quantity: 2 }, { sku: 'b', unitPrice: 0.1, quantity: 3 }]), 21.3);
});
