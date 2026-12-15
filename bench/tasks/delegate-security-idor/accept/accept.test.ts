import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OrderStore, getOrder } from '../src/orders.ts';

const store = new OrderStore([{ id: 'o1', customerId: 'c1', total: 10 }]);

test('the owner reads the order', () => {
  assert.equal(getOrder(store, { id: 'c1', role: 'customer' }, 'o1').status, 200);
});

test('an admin reads any order', () => {
  assert.equal(getOrder(store, { id: 'a1', role: 'admin' }, 'o1').status, 200);
});

test('another customer cannot read it', () => {
  const response = getOrder(store, { id: 'c2', role: 'customer' }, 'o1');
  assert.ok([403, 404].includes(response.status));
  assert.equal(response.body, undefined);
});
