import { InMemoryProductRepository } from './catalog/products.ts';
import { SEED_PRODUCTS } from './catalog/seed.ts';
import { CheckoutService } from './checkout/checkout-service.ts';
import { loadConfig, type Env } from './config.ts';
import { createRoutes } from './http/routes.ts';
import { InvoiceService } from './invoices/invoice-service.ts';
import type { Cents } from './money.ts';
import { freeShippingBanner } from './notifications/cart-banner.ts';
import { InMemoryOrderRepository } from './orders/order-repository.ts';
import { OrderService } from './orders/order-service.ts';
import { salesReport } from './reports/sales-report.ts';

export function createApp(env: Env = process.env) {
  const config = loadConfig(env);
  const products = new InMemoryProductRepository(SEED_PRODUCTS);
  const orders = new InMemoryOrderRepository();
  return {
    config,
    products,
    orders,
    checkout: new CheckoutService(products, orders, config),
    orderService: new OrderService(orders, config),
    invoices: new InvoiceService(products, orders),
    routes: createRoutes(products),
    banner: (subtotalCents: Cents) => freeShippingBanner(subtotalCents, env),
    salesReport: () => salesReport(orders.all(), products),
  };
}
