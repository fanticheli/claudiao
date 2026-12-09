import { test } from 'node:test';
import assert from 'node:assert/strict';
import { taxFor } from '../src/tax/tax.ts';

test('standard and reduced regions use their own rate', () => {
  assert.equal(taxFor(1000, 'standard'), 100);
  assert.equal(taxFor(1000, 'reduced'), 50);
});
