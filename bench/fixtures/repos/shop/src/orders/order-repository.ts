import { NotFoundError } from '../errors.ts';
import type { Cents } from '../money.ts';
import type { Destination } from '../shipping/shipping.ts';
import type { Region } from '../tax/tax.ts';

export interface CartLine {
  sku: string;
  quantity: number;
}

export type OrderStatus = 'placed' | 'shipped' | 'cancelled';

export interface Order {
  id: string;
  customerId: string;
  lines: CartLine[];
  region: Region;
  destination: Destination;
  weightKg: number;
  subtotalCents: Cents;
  shippingCents: Cents;
  taxCents: Cents;
  totalCents: Cents;
  status: OrderStatus;
}

export type NewOrder = Omit<Order, 'id' | 'status'>;

export interface OrderRepository {
  create(data: NewOrder): Order;
  find(id: string): Order;
  save(order: Order): void;
  all(): Order[];
}

export class InMemoryOrderRepository implements OrderRepository {
  private readonly orders = new Map<string, Order>();
  private sequence = 0;

  create(data: NewOrder): Order {
    this.sequence += 1;
    const order: Order = { ...data, id: `o-${this.sequence}`, status: 'placed' };
    this.orders.set(order.id, order);
    return order;
  }

  find(id: string): Order {
    const order = this.orders.get(id);
    if (!order) throw new NotFoundError('order', id);
    return order;
  }

  save(order: Order): void {
    this.orders.set(order.id, order);
  }

  all(): Order[] {
    return [...this.orders.values()];
  }
}
