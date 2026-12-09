import { lineTotal } from '../catalog/pricing.ts';
import type { ProductRepository } from '../catalog/products.ts';
import { formatMoney, type Cents } from '../money.ts';
import type { OrderRepository } from '../orders/order-repository.ts';
import { TAX_RATE_PERCENT } from '../tax/tax.ts';

export interface InvoiceLine {
  sku: string;
  name: string;
  quantity: number;
  totalCents: Cents;
}

export interface Invoice {
  orderId: string;
  lines: InvoiceLine[];
  subtotalCents: Cents;
  taxCents: Cents;
  shippingCents: Cents;
  totalCents: Cents;
}

export class InvoiceService {
  constructor(
    private readonly products: ProductRepository,
    private readonly orders: OrderRepository,
  ) {}

  buildInvoice(orderId: string): Invoice {
    const order = this.orders.find(orderId);
    const lines = order.lines.map((line) => {
      const product = this.products.find(line.sku);
      return { sku: product.sku, name: product.name, quantity: line.quantity, totalCents: lineTotal(product, line.quantity) };
    });
    const subtotalCents = lines.reduce((sum, line) => sum + line.totalCents, 0);
    const taxCents = Math.round((subtotalCents * TAX_RATE_PERCENT[order.region]) / 100);
    return { orderId, lines, subtotalCents, taxCents, shippingCents: order.shippingCents, totalCents: subtotalCents + taxCents + order.shippingCents };
  }

  render(invoice: Invoice): string {
    const lines = invoice.lines.map((line) => `${line.quantity} x ${line.name}  ${formatMoney(line.totalCents)}`);
    return [
      `Invoice for order ${invoice.orderId}`,
      ...lines,
      `Subtotal  ${formatMoney(invoice.subtotalCents)}`,
      `Tax  ${formatMoney(invoice.taxCents)}`,
      `Shipping  ${formatMoney(invoice.shippingCents)}`,
      `Total  ${formatMoney(invoice.totalCents)}`,
    ].join('\n');
  }
}
