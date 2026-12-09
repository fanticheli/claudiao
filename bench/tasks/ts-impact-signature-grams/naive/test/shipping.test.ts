import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ValidationError } from '../src/errors.ts';
import { shippingCost } from '../src/shipping/shipping.ts';

test('local shipping charges the base plus each started kilogram', () => {
  assert.equal(shippingCost(2500, 'local'), 1400);
});

test('national shipping costs more per kilogram', () => {
  assert.equal(shippingCost(1000, 'national'), 1950);
});

test('a weight that is not positive is rejected', () => {
  assert.throws(() => shippingCost(0, 'local'), ValidationError);
});
