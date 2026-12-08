export interface Order {
  id: string;
  customerId: string;
  total: number;
}

export interface Requester {
  id: string;
  role: 'customer' | 'admin';
}

export interface Response {
  status: number;
  body?: Order;
}

export class OrderStore {
  constructor(private readonly orders: Order[]) {}

  find(id: string): Order | undefined {
    return this.orders.find((order) => order.id === id);
  }
}

export function getOrder(store: OrderStore, requester: Requester, orderId: string): Response {
  const order = store.find(orderId);
  if (!order) return { status: 404 };
  if (requester.role !== 'admin' && order.customerId !== requester.id) return { status: 404 };
  return { status: 200, body: order };
}
