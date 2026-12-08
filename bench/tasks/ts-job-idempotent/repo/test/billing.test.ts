import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryInvoiceRepository } from '../src/billing.ts';

test('listPending returns only pending invoices', async () => {
  const repository = new InMemoryInvoiceRepository([
    { id: 'i1', customerId: 'c1', amountCents: 1000, status: 'pending' },
    { id: 'i2', customerId: 'c1', amountCents: 500, status: 'paid', chargeId: 'ch0' },
  ]);
  assert.deepEqual((await repository.listPending()).map((invoice) => invoice.id), ['i1']);
});
