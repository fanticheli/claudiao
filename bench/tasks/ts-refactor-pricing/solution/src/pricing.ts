export interface Item {
  price: number;
  quantity: number;
  category: 'food' | 'books' | 'other';
}

export interface Order {
  items: Item[];
  coupon?: string;
  country: 'BR' | 'US';
  express: boolean;
}

function lineTotal(item: Item, country: Order['country']): number {
  const gross = item.price * item.quantity;
  if (item.category === 'books' && item.quantity >= 3) return gross * 0.9;
  if (item.category === 'food' && country === 'BR') return gross * 0.95;
  return gross;
}

function applyCoupon(subtotal: number, coupon: string | undefined): number {
  if (coupon === 'TEN') return subtotal - subtotal * 0.1;
  if (coupon === 'FIVEOFF' && subtotal > 50) return subtotal - 5;
  return subtotal;
}

function shippingFor(subtotal: number, express: boolean): number {
  if (subtotal < 100) return express ? 25 : 10;
  return express ? 15 : 0;
}

export function calculateTotal(order: Order): number {
  const subtotal = applyCoupon(order.items.reduce((sum, item) => sum + lineTotal(item, order.country), 0), order.coupon);
  const tax = subtotal * (order.country === 'BR' ? 0.17 : 0.08);
  return Math.round((subtotal + tax + shippingFor(subtotal, order.express)) * 100) / 100;
}
