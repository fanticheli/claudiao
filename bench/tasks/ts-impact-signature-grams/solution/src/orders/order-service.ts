import type { ShopConfig } from '../config.ts';
import { DomainError } from '../errors.ts';
import { logger } from '../logger.ts';
import { shippingCost, type Destination } from '../shipping/shipping.ts';
import type { Order, OrderRepository } from './order-repository.ts';

export class OrderService {
  constructor(
    private readonly orders: OrderRepository,
    private readonly config: ShopConfig,
  ) {}

  changeDestination(orderId: string, destination: Destination): Order {
    const order = this.editable(orderId);
    const shippingCents = order.subtotalCents >= this.config.freeShippingThresholdCents ? 0 : shippingCost(order.weightKg * 1000, destination);
    const updated: Order = { ...order, destination, shippingCents, totalCents: order.subtotalCents + shippingCents + order.taxCents };
    this.orders.save(updated);
    logger.info('order destination changed', { orderId, destination, shippingCents });
    return updated;
  }

  cancel(orderId: string): Order {
    const cancelled: Order = { ...this.editable(orderId), status: 'cancelled' };
    this.orders.save(cancelled);
    logger.info('order cancelled', { orderId });
    return cancelled;
  }

  markShipped(orderId: string): Order {
    const shipped: Order = { ...this.editable(orderId), status: 'shipped' };
    this.orders.save(shipped);
    logger.info('order shipped', { orderId });
    return shipped;
  }

  private editable(orderId: string): Order {
    const order = this.orders.find(orderId);
    if (order.status !== 'placed') throw new DomainError('order_not_editable', `order ${orderId} is ${order.status}`);
    return order;
  }
}
