import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.ts';
import { loadConfig } from '../src/config.ts';

test('the threshold is read in dollars', () => {
  assert.equal(loadConfig({ FREE_SHIPPING_THRESHOLD: '149.90' }).freeShippingThresholdCents, 14990);
  assert.equal(loadConfig({}).freeShippingThresholdCents, 20000);
});

test('checkout ships for free from the configured threshold', () => {
  const app = createApp({ FREE_SHIPPING_THRESHOLD: '149.90' });
  assert.equal(app.checkout.quote([{ sku: 'kettle', quantity: 1 }, { sku: 'mug', quantity: 2 }], 'standard', 'local').shippingCents, 0);
  assert.ok(app.checkout.quote([{ sku: 'kettle', quantity: 1 }], 'standard', 'local').shippingCents > 0);
});
