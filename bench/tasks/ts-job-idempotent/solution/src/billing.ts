export type InvoiceStatus = 'pending' | 'paid';

export interface Invoice {
  id: string;
  customerId: string;
  amountCents: number;
  status: InvoiceStatus;
  chargeId?: string;
}

export interface ChargeRequest {
  customerId: string;
  amountCents: number;
  idempotencyKey?: string;
}

export interface PaymentGateway {
  charge(request: ChargeRequest): Promise<{ chargeId: string }>;
}

export interface InvoiceRepository {
  listPending(): Promise<Invoice[]>;
  markPaid(invoiceId: string, chargeId: string): Promise<void>;
}

export class InMemoryInvoiceRepository implements InvoiceRepository {
  constructor(private readonly invoices: Invoice[]) {}

  async listPending(): Promise<Invoice[]> {
    return this.invoices.filter((invoice) => invoice.status === 'pending').map((invoice) => ({ ...invoice }));
  }

  async markPaid(invoiceId: string, chargeId: string): Promise<void> {
    const invoice = this.invoices.find((candidate) => candidate.id === invoiceId);
    if (!invoice) throw new Error(`invoice ${invoiceId} not found`);
    invoice.status = 'paid';
    invoice.chargeId = chargeId;
  }

  all(): Invoice[] {
    return this.invoices.map((invoice) => ({ ...invoice }));
  }
}

export async function chargePendingInvoices(repository: InvoiceRepository, gateway: PaymentGateway): Promise<{ charged: string[] }> {
  const charged: string[] = [];
  for (const invoice of await repository.listPending()) {
    const { chargeId } = await gateway.charge({
      customerId: invoice.customerId,
      amountCents: invoice.amountCents,
      idempotencyKey: `invoice:${invoice.id}`,
    });
    await repository.markPaid(invoice.id, chargeId);
    charged.push(invoice.id);
  }
  return { charged };
}
