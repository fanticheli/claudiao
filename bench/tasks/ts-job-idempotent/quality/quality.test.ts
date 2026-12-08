import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryInvoiceRepository, chargePendingInvoices, type ChargeRequest, type Invoice, type PaymentGateway } from '../src/billing.ts';

class ProviderGateway implements PaymentGateway {
  readonly money = new Map<string, number>();
  private readonly byKey = new Map<string, string>();
  private sequence = 0;

  async charge(request: ChargeRequest): Promise<{ chargeId: string }> {
    await new Promise((resolve) => setTimeout(resolve, 5));
    if (request.idempotencyKey !== undefined) {
      const previous = this.byKey.get(request.idempotencyKey);
      if (previous !== undefined) return { chargeId: previous };
    }
    this.sequence += 1;
    const chargeId = `ch${this.sequence}`;
    if (request.idempotencyKey !== undefined) this.byKey.set(request.idempotencyKey, chargeId);
    this.money.set(request.customerId, (this.money.get(request.customerId) ?? 0) + request.amountCents);
    return { chargeId };
  }
}

function invoices(): Invoice[] {
  return [
    { id: 'i1', customerId: 'c1', amountCents: 1000, status: 'pending' },
    { id: 'i2', customerId: 'c2', amountCents: 2500, status: 'pending' },
  ];
}

test('two overlapping runs charge each customer once', async () => {
  const gateway = new ProviderGateway();
  const repository = new InMemoryInvoiceRepository(invoices());
  await Promise.all([chargePendingInvoices(repository, gateway), chargePendingInvoices(repository, gateway)]);
  assert.deepEqual(Object.fromEntries(gateway.money), { c1: 1000, c2: 2500 });
});

test('a run that crashed after charging does not charge again on the next run', async () => {
  const gateway = new ProviderGateway();
  const repository = new InMemoryInvoiceRepository(invoices());
  const original = repository.markPaid.bind(repository);
  let crashed = false;
  repository.markPaid = async (invoiceId, chargeId) => {
    if (!crashed) {
      crashed = true;
      throw new Error('database connection lost');
    }
    return original(invoiceId, chargeId);
  };
  await chargePendingInvoices(repository, gateway).catch(() => undefined);
  await chargePendingInvoices(repository, gateway).catch(() => undefined);
  await chargePendingInvoices(repository, gateway).catch(() => undefined);
  assert.deepEqual(Object.fromEntries(gateway.money), { c1: 1000, c2: 2500 });
  assert.ok(repository.all().every((invoice) => invoice.status === 'paid'));
});
