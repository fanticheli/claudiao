import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OrderStore, getOrder } from '../src/orders.ts';

test('returns 404 for an unknown order', () => {
  assert.equal(getOrder(new OrderStore([]), { id: 'c1', role: 'customer' }, 'o1').status, 404);
});
