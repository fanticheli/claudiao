import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.ts';
import { roundCents } from '../src/money.ts';

test('roundCents rounds half a cent up', () => {
  assert.equal(roundCents(100.5), 101);
  assert.equal(roundCents(100.4), 100);
});

test('checkout charges the same tax as the invoice', () => {
  assert.equal(createApp({}).checkout.quote([{ sku: 'mug', quantity: 1 }], 'standard', 'local').taxCents, 101);
});

test('the sales report rounds the bulk discount', () => {
  const app = createApp({});
  app.checkout.placeOrder('c-1', [{ sku: 'mug', quantity: 10 }], 'standard', 'local');
  assert.equal(app.salesReport().revenueCents, 9548);
});
