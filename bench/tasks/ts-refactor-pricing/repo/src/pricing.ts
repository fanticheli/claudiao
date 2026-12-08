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

export function calculateTotal(order: Order): number {
  let total = 0;
  for (let i = 0; i < order.items.length; i++) {
    const it = order.items[i];
    let line = it.price * it.quantity;
    if (it.category === 'books') {
      if (it.quantity >= 3) {
        line = line * 0.9;
      }
    } else if (it.category === 'food') {
      if (order.country === 'BR') {
        line = line * 0.95;
      }
    }
    total = total + line;
  }
  if (order.coupon) {
    if (order.coupon === 'TEN') {
      total = total - total * 0.1;
    } else if (order.coupon === 'FIVEOFF') {
      if (total > 50) {
        total = total - 5;
      }
    }
  }
  let tax = 0;
  if (order.country === 'BR') {
    tax = total * 0.17;
  } else {
    tax = total * 0.08;
  }
  let shipping = 0;
  if (total < 100) {
    if (order.express) {
      shipping = 25;
    } else {
      shipping = 10;
    }
  } else {
    if (order.express) {
      shipping = 15;
    }
  }
  return Math.round((total + tax + shipping) * 100) / 100;
}
