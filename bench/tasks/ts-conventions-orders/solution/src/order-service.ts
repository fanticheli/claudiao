import { DomainError } from './errors.ts';
import { logger } from './logger.ts';
import type { Order, OrderRepository } from './order-repository.ts';
import type { PaymentsClient } from './payments.ts';

export class OrderService {
  constructor(
    private readonly orders: OrderRepository,
    private readonly payments: PaymentsClient,
  ) {}

  private async load(orderId: string): Promise<Order> {
    const order = await this.orders.find(orderId);
    if (!order) throw new DomainError('order_not_found', `order ${orderId} not found`);
    return order;
  }

  async markPaid(orderId: string): Promise<Order> {
    const order = await this.load(orderId);
    if (order.status !== 'pending') {
      throw new DomainError('order_not_payable', `order ${orderId} is ${order.status}`);
    }
    const paid: Order = { ...order, status: 'paid' };
    await this.orders.save(paid);
    logger.info('order_paid', { orderId, amountCents: order.amountCents });
    return paid;
  }

  async ship(orderId: string): Promise<Order> {
    const order = await this.load(orderId);
    if (order.status !== 'paid') {
      throw new DomainError('order_not_shippable', `order ${orderId} is ${order.status}`);
    }
    const shipped: Order = { ...order, status: 'shipped' };
    await this.orders.save(shipped);
    logger.info('order_shipped', { orderId });
    return shipped;
  }

  async cancelOrder(orderId: string, reason: string): Promise<Order> {
    const order = await this.load(orderId);
    if (order.status !== 'pending' && order.status !== 'paid') {
      throw new DomainError('order_not_cancellable', `order ${orderId} is ${order.status}`);
    }
    if (order.status === 'paid') await this.payments.refund(orderId, order.amountCents);
    const cancelled: Order = { ...order, status: 'cancelled', cancelReason: reason };
    await this.orders.save(cancelled);
    logger.info('order_cancelled', { orderId, reason, refundedCents: order.status === 'paid' ? order.amountCents : 0 });
    return cancelled;
  }
}
