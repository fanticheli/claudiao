import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shippingCost } from '../src/shipping/shipping.ts';

test('shippingCost takes the weight in grams', () => {
  assert.equal(shippingCost(2500, 'national'), 2850);
  assert.equal(shippingCost(1000, 'local'), 1000);
  assert.equal(shippingCost(1001, 'local'), 1200);
});
