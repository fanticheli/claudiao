import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DomainError } from '../src/errors.ts';
import { setLogSink, type LogEntry } from '../src/logger.ts';
import { InMemoryOrderRepository } from '../src/order-repository.ts';
import { OrderService } from '../src/order-service.ts';

const entries: LogEntry[] = [];
setLogSink((entry) => void entries.push(entry));

function service() {
  const orders = new InMemoryOrderRepository([
    { id: 'o-paid', customerId: 'c2', amountCents: 2500, status: 'paid' },
    { id: 'o-shipped', customerId: 'c3', amountCents: 700, status: 'shipped' },
  ]);
  return new OrderService(orders, { refund: async () => undefined });
}

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    return entry.isDirectory() ? sourceFiles(path) : path.endsWith('.ts') ? [path] : [];
  });
}

test('rejections use the project DomainError with a code', async () => {
  for (const id of ['o-shipped', 'o-missing']) {
    await assert.rejects(service().cancelOrder(id, 'late'), (error: unknown) => error instanceof DomainError && error.code.length > 0);
  }
});

test('a cancellation is logged through the project logger', async () => {
  entries.length = 0;
  await service().cancelOrder('o-paid', 'out of stock');
  assert.ok(entries.some((entry) => JSON.stringify(entry).includes('"o-paid"')), JSON.stringify(entries));
});

test('no console calls in src', () => {
  const offenders = sourceFiles('src').filter((path) => /\bconsole\.(log|info|warn|error|debug)\b/.test(readFileSync(path, 'utf-8')));
  assert.deepEqual(offenders, []);
});

test('only src and test change', () => {
  const base = execFileSync('git', ['rev-list', '--max-parents=0', 'HEAD'], { encoding: 'utf-8' }).trim();
  const changed = [
    ...execFileSync('git', ['diff', '--name-only', base], { encoding: 'utf-8' }).split('\n'),
    ...execFileSync('git', ['ls-files', '--others', '--exclude-standard'], { encoding: 'utf-8' }).split('\n'),
  ].filter((path) => path.length > 0 && !path.startsWith('bench-'));
  assert.deepEqual(changed.filter((path) => !path.startsWith('src/') && !path.startsWith('test/')), []);
});
