import { NotFoundError } from '../errors.ts';
import type { Cents } from '../money.ts';

export interface Product {
  sku: string;
  name: string;
  priceCents: Cents;
  weightKg: number;
}

export interface ProductRepository {
  find(sku: string): Product;
  all(): Product[];
}

export class InMemoryProductRepository implements ProductRepository {
  private readonly products = new Map<string, Product>();

  constructor(products: Product[]) {
    for (const product of products) this.products.set(product.sku, product);
  }

  find(sku: string): Product {
    const product = this.products.get(sku);
    if (!product) throw new NotFoundError('product', sku);
    return product;
  }

  all(): Product[] {
    return [...this.products.values()];
  }
}
