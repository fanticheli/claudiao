import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyCoupon } from '../src/cart.ts';

test('a percent coupon takes a share of the total', () => {
  assert.equal(applyCoupon(80, { kind: 'percent', value: 25 }), 60);
});

test('a fixed coupon takes an amount off the total', () => {
  assert.equal(applyCoupon(80, { kind: 'fixed', value: 25 }), 55);
});

test('the result never goes below zero', () => {
  assert.equal(applyCoupon(20, { kind: 'fixed', value: 30 }), 0);
});

test('the result is rounded to cents', () => {
  assert.equal(applyCoupon(9.99, { kind: 'percent', value: 33 }), 6.69);
});
