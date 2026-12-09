import { lineTotal } from '../catalog/pricing.ts';
import type { ProductRepository } from '../catalog/products.ts';
import type { Cents } from '../money.ts';
import type { Order } from '../orders/order-repository.ts';

export interface SkuSales {
  quantity: number;
  revenueCents: Cents;
}

export interface SalesReport {
  orders: number;
  revenueCents: Cents;
  bySku: Record<string, SkuSales>;
}

export function salesReport(orders: Order[], products: ProductRepository): SalesReport {
  const counted = orders.filter((order) => order.status !== 'cancelled');
  const bySku: Record<string, SkuSales> = {};
  let revenueCents = 0;
  for (const order of counted) {
    for (const line of order.lines) {
      const revenue = lineTotal(products.find(line.sku), line.quantity);
      const current = bySku[line.sku] ?? { quantity: 0, revenueCents: 0 };
      bySku[line.sku] = { quantity: current.quantity + line.quantity, revenueCents: current.revenueCents + revenue };
      revenueCents += revenue;
    }
  }
  return { orders: counted.length, revenueCents, bySku };
}
