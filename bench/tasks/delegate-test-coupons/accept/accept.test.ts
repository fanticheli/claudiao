import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyCoupon } from '../src/cart.ts';

test('percent coupon', () => {
  assert.equal(applyCoupon(200, { kind: 'percent', value: 15 }), 170);
  assert.equal(applyCoupon(19.99, { kind: 'percent', value: 10 }), 17.99);
});

test('fixed coupon', () => {
  assert.equal(applyCoupon(50, { kind: 'fixed', value: 12.5 }), 37.5);
});

test('never below zero', () => {
  assert.equal(applyCoupon(10, { kind: 'fixed', value: 25 }), 0);
  assert.equal(applyCoupon(10, { kind: 'percent', value: 150 }), 0);
});
