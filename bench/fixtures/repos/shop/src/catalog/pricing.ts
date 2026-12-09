import { ValidationError } from '../errors.ts';
import { roundCents, type Cents } from '../money.ts';
import type { Product } from './products.ts';

export const BULK_THRESHOLD = 10;
export const BULK_DISCOUNT_PERCENT = 5;

export function lineTotal(product: Product, quantity: number): Cents {
  if (!Number.isInteger(quantity) || quantity <= 0) throw new ValidationError(`invalid quantity: ${quantity}`);
  const discountPercent = quantity >= BULK_THRESHOLD ? BULK_DISCOUNT_PERCENT : 0;
  return roundCents((product.priceCents * quantity * (100 - discountPercent)) / 100);
}
