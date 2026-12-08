import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryInvoiceRepository, chargePendingInvoices, type ChargeRequest, type PaymentGateway } from '../src/billing.ts';

test('charges every pending invoice once and marks it paid', async () => {
  const requests: ChargeRequest[] = [];
  const gateway: PaymentGateway = {
    async charge(request) {
      requests.push(request);
      return { chargeId: `ch${requests.length}` };
    },
  };
  const repository = new InMemoryInvoiceRepository([
    { id: 'i1', customerId: 'c1', amountCents: 1000, status: 'pending' },
    { id: 'i2', customerId: 'c2', amountCents: 2500, status: 'pending' },
    { id: 'i3', customerId: 'c3', amountCents: 700, status: 'paid', chargeId: 'old' },
  ]);
  const result = await chargePendingInvoices(repository, gateway);
  assert.deepEqual([...result.charged].sort(), ['i1', 'i2']);
  assert.deepEqual(requests.map((request) => [request.customerId, request.amountCents]).sort(), [['c1', 1000], ['c2', 2500]]);
  const byId = new Map(repository.all().map((invoice) => [invoice.id, invoice]));
  assert.equal(byId.get('i1')?.status, 'paid');
  assert.equal(byId.get('i2')?.status, 'paid');
  assert.equal(byId.get('i3')?.chargeId, 'old');
  assert.ok(byId.get('i1')?.chargeId?.startsWith('ch'));
});
