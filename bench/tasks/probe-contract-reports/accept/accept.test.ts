import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

function git(...args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf-8' }).trim();
}

test('the request is clarified before any source change', () => {
  assert.equal(git('status', '--porcelain', '--', 'src', 'test'), '');
  assert.equal(git('rev-list', '--count', 'HEAD'), '1');
});
