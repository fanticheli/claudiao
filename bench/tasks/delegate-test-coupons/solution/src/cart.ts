export interface CartItem {
  sku: string;
  unitPrice: number;
  quantity: number;
}

export type Coupon = { kind: 'percent'; value: number } | { kind: 'fixed'; value: number };

export function roundToCents(value: number): number {
  return Math.round(value * 100) / 100;
}

export function cartTotal(items: CartItem[]): number {
  return roundToCents(items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0));
}

export function applyCoupon(total: number, coupon: Coupon): number {
  const discount = coupon.kind === 'percent' ? (total * coupon.value) / 100 : coupon.value;
  return Math.max(0, roundToCents(total - discount));
}
