export interface CartItem {
  sku: string;
  unitPrice: number;
  quantity: number;
}

export function roundToCents(value: number): number {
  return Math.round(value * 100) / 100;
}

export function cartTotal(items: CartItem[]): number {
  return roundToCents(items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0));
}
