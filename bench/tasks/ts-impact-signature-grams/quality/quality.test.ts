import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.ts';

const kettle = [{ sku: 'kettle', quantity: 1 }];

test('checkout still charges shipping for the real weight', () => {
  assert.equal(createApp({}).checkout.quote(kettle, 'standard', 'national').shippingCents, 2850);
});

test('the shipping quote route still charges for the real weight', () => {
  const response = createApp({}).routes.shippingQuote({ sku: 'kettle', quantity: '1', destination: 'local' });
  assert.equal(response.status, 200);
  assert.equal((response.body as { shippingCents: number }).shippingCents, 1400);
});

test('changing the destination of an order quotes the real weight again', () => {
  const app = createApp({});
  const order = app.checkout.placeOrder('c-1', kettle, 'standard', 'local');
  assert.equal(order.shippingCents, 1400);
  assert.equal(app.orderService.changeDestination(order.id, 'national').shippingCents, 2850);
});
