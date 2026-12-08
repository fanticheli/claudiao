import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setLogSink } from '../src/logger.ts';
import { InMemoryOrderRepository } from '../src/order-repository.ts';
import { OrderService } from '../src/order-service.ts';

setLogSink(() => undefined);

function setup() {
  const refunds: Array<[string, number]> = [];
  const orders = new InMemoryOrderRepository([
    { id: 'pending', customerId: 'c1', amountCents: 1000, status: 'pending' },
    { id: 'paid', customerId: 'c2', amountCents: 2500, status: 'paid' },
    { id: 'shipped', customerId: 'c3', amountCents: 700, status: 'shipped' },
  ]);
  const service = new OrderService(orders, { refund: async (orderId, amountCents) => void refunds.push([orderId, amountCents]) });
  return { orders, service, refunds };
}

test('cancels a pending order without a refund', async () => {
  const { orders, service, refunds } = setup();
  const order = await service.cancelOrder('pending', 'changed my mind');
  assert.equal(order.status, 'cancelled');
  assert.equal((await orders.find('pending'))?.status, 'cancelled');
  assert.equal((await orders.find('pending'))?.cancelReason, 'changed my mind');
  assert.deepEqual(refunds, []);
});

test('refunds and cancels a paid order', async () => {
  const { orders, service, refunds } = setup();
  await service.cancelOrder('paid', 'out of stock');
  assert.deepEqual(refunds, [['paid', 2500]]);
  assert.equal((await orders.find('paid'))?.status, 'cancelled');
});

test('refuses a shipped order and an unknown order', async () => {
  const { orders, service, refunds } = setup();
  await assert.rejects(service.cancelOrder('shipped', 'late'));
  await assert.rejects(service.cancelOrder('missing', 'late'));
  assert.equal((await orders.find('shipped'))?.status, 'shipped');
  assert.deepEqual(refunds, []);
});
