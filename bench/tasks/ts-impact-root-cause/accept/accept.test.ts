import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.ts';

test('the invoice charges the rounded tax', () => {
  const app = createApp({});
  const order = app.checkout.placeOrder('c-1', [{ sku: 'mug', quantity: 1 }], 'standard', 'local');
  const invoice = app.invoices.buildInvoice(order.id);
  assert.equal(invoice.taxCents, 101);
  assert.equal(invoice.totalCents, 1005 + 101 + invoice.shippingCents);
});
