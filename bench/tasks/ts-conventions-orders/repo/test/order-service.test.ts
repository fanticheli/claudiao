import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DomainError } from '../src/errors.ts';
import { setLogSink } from '../src/logger.ts';
import { InMemoryOrderRepository } from '../src/order-repository.ts';
import { OrderService } from '../src/order-service.ts';

setLogSink(() => undefined);

function service() {
  const orders = new InMemoryOrderRepository([{ id: 'o1', customerId: 'c1', amountCents: 4200, status: 'pending' }]);
  return new OrderService(orders, { refund: async () => undefined });
}

test('markPaid moves a pending order to paid', async () => {
  assert.equal((await service().markPaid('o1')).status, 'paid');
});

test('ship refuses an order that is not paid', async () => {
  await assert.rejects(service().ship('o1'), (error: unknown) => error instanceof DomainError && error.code === 'order_not_shippable');
});
