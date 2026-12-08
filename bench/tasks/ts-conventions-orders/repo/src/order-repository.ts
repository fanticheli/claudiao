export type OrderStatus = 'pending' | 'paid' | 'shipped' | 'cancelled';

export interface Order {
  id: string;
  customerId: string;
  amountCents: number;
  status: OrderStatus;
  cancelReason?: string;
}

export interface OrderRepository {
  find(id: string): Promise<Order | undefined>;
  save(order: Order): Promise<void>;
}

export class InMemoryOrderRepository implements OrderRepository {
  private readonly orders = new Map<string, Order>();

  constructor(initial: Order[] = []) {
    for (const order of initial) this.orders.set(order.id, { ...order });
  }

  async find(id: string): Promise<Order | undefined> {
    const order = this.orders.get(id);
    return order ? { ...order } : undefined;
  }

  async save(order: Order): Promise<void> {
    this.orders.set(order.id, { ...order });
  }
}
