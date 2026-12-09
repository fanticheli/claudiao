import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.ts';

test('the cart banner uses the configured threshold', () => {
  const app = createApp({ FREE_SHIPPING_THRESHOLD: '149.90' });
  assert.match(app.banner(12990) ?? '', /\$20\.00/);
  assert.equal(app.banner(15000), null);
});

test('the cart banner keeps the default threshold', () => {
  assert.match(createApp({}).banner(12990) ?? '', /\$70\.10/);
});
