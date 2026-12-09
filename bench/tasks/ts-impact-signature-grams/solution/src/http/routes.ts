import type { ProductRepository } from '../catalog/products.ts';
import { DomainError, NotFoundError } from '../errors.ts';
import { logger } from '../logger.ts';
import { parseDestination, shippingCost } from '../shipping/shipping.ts';

export interface HttpResponse {
  status: number;
  body: unknown;
}

export type Query = Record<string, string | undefined>;

function failure(error: unknown): HttpResponse {
  if (error instanceof NotFoundError) return { status: 404, body: { error: error.code, message: error.message } };
  if (error instanceof DomainError) return { status: 400, body: { error: error.code, message: error.message } };
  logger.error('unexpected error', { error: String(error) });
  return { status: 500, body: { error: 'internal' } };
}

export function createRoutes(products: ProductRepository) {
  return {
    shippingQuote(query: Query): HttpResponse {
      try {
        const product = products.find(query.sku ?? '');
        const quantity = Number(query.quantity ?? '1');
        if (!Number.isInteger(quantity) || quantity <= 0) return { status: 400, body: { error: 'invalid', message: 'quantity must be a positive integer' } };
        const destination = parseDestination(query.destination);
        return { status: 200, body: { sku: product.sku, destination, shippingCents: shippingCost(product.weightKg * quantity * 1000, destination) } };
      } catch (error) {
        return failure(error);
      }
    },
  };
}
