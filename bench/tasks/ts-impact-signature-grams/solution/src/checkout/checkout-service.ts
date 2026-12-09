import { lineTotal } from '../catalog/pricing.ts';
import type { ProductRepository } from '../catalog/products.ts';
import type { ShopConfig } from '../config.ts';
import { ValidationError } from '../errors.ts';
import { logger } from '../logger.ts';
import type { Cents } from '../money.ts';
import type { CartLine, Order, OrderRepository } from '../orders/order-repository.ts';
import { shippingCost, type Destination } from '../shipping/shipping.ts';
import { taxFor, type Region } from '../tax/tax.ts';

export interface Quote {
  weightKg: number;
  subtotalCents: Cents;
  shippingCents: Cents;
  taxCents: Cents;
  totalCents: Cents;
}

export class CheckoutService {
  constructor(
    private readonly products: ProductRepository,
    private readonly orders: OrderRepository,
    private readonly config: ShopConfig,
  ) {}

  quote(lines: CartLine[], region: Region, destination: Destination): Quote {
    if (lines.length === 0) throw new ValidationError('the cart is empty');
    let subtotalCents = 0;
    let weightKg = 0;
    for (const line of lines) {
      const product = this.products.find(line.sku);
      subtotalCents += lineTotal(product, line.quantity);
      weightKg += product.weightKg * line.quantity;
    }
    const shippingCents = subtotalCents >= this.config.freeShippingThresholdCents ? 0 : shippingCost(weightKg * 1000, destination);
    const taxCents = taxFor(subtotalCents, region);
    return { weightKg, subtotalCents, shippingCents, taxCents, totalCents: subtotalCents + shippingCents + taxCents };
  }

  placeOrder(customerId: string, lines: CartLine[], region: Region, destination: Destination): Order {
    const quote = this.quote(lines, region, destination);
    const order = this.orders.create({ customerId, lines, region, destination, ...quote });
    logger.info('order placed', { orderId: order.id, customerId, totalCents: order.totalCents });
    return order;
  }
}
