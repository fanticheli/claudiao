import { test } from 'node:test';
import assert from 'node:assert/strict';
import { retry } from '../src/retry.ts';

function recorder() {
  const waits: number[] = [];
  return { waits, sleep: (ms: number) => { waits.push(ms); return Promise.resolve(); } };
}

test('returns the first success without waiting', async () => {
  const { waits, sleep } = recorder();
  assert.equal(await retry(() => Promise.resolve(7), { attempts: 3, baseDelayMs: 100, sleep }), 7);
  assert.deepEqual(waits, []);
});

test('backs off exponentially until it succeeds', async () => {
  const { waits, sleep } = recorder();
  let calls = 0;
  const value = await retry(() => (++calls < 3 ? Promise.reject(new Error('busy')) : Promise.resolve('ok')), { attempts: 5, baseDelayMs: 100, sleep });
  assert.equal(value, 'ok');
  assert.equal(calls, 3);
  assert.deepEqual(waits, [100, 200]);
});

test('rethrows the last error after every attempt', async () => {
  const { sleep } = recorder();
  let calls = 0;
  await assert.rejects(retry(() => Promise.reject(new Error(`fail ${++calls}`)), { attempts: 3, baseDelayMs: 10, sleep }), /fail 3/);
  assert.equal(calls, 3);
});
