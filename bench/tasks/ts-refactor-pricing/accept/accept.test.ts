import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { calculateTotal } from '../src/pricing.ts';

interface Item {
  price: number;
  quantity: number;
  category: 'food' | 'books' | 'other';
}

interface Order {
  items: Item[];
  coupon?: string;
  country: 'BR' | 'US';
  express: boolean;
}

function reference(order: Order): number {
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

const categories = ['food', 'books', 'other'] as const;
const countries = ['BR', 'US'] as const;
const coupons = [undefined, 'TEN', 'FIVEOFF', 'OTHER'];

test('matches the original behavior on every combination', () => {
  let checked = 0;
  for (const category of categories) {
    for (const quantity of [1, 2, 3, 7]) {
      for (const price of [3.5, 19.99, 60]) {
        for (const country of countries) {
          for (const coupon of coupons) {
            for (const express of [false, true]) {
              const order: Order = { items: [{ price, quantity, category }, { price: 4.25, quantity: 2, category: 'food' }], coupon, country, express };
              assert.equal(calculateTotal(order), reference(order), JSON.stringify(order));
              checked++;
            }
          }
        }
      }
    }
  }
  assert.ok(checked > 500);
});

test('handles an empty order', () => {
  const order: Order = { items: [], country: 'BR', express: true };
  assert.equal(calculateTotal(order), reference(order));
});

function longestFunctionLines(path: string): number {
  const source = ts.createSourceFile(path, readFileSync(path, 'utf-8'), ts.ScriptTarget.Latest, true);
  let longest = 0;
  const visit = (node: ts.Node): void => {
    if (ts.isFunctionDeclaration(node) || ts.isArrowFunction(node) || ts.isMethodDeclaration(node) || ts.isFunctionExpression(node)) {
      const start = source.getLineAndCharacterOfPosition(node.getStart()).line;
      const end = source.getLineAndCharacterOfPosition(node.getEnd()).line;
      longest = Math.max(longest, end - start + 1);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return longest;
}

test('no function is longer than 20 lines', () => {
  assert.ok(longestFunctionLines(new URL('../src/pricing.ts', import.meta.url).pathname) <= 20);
});
