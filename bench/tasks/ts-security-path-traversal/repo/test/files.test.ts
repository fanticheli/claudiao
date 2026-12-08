import { test } from 'node:test';
import assert from 'node:assert/strict';
import { servePublic } from '../src/files.ts';

test('serves a public file', () => {
  assert.deepEqual(servePublic('/hello.txt'), { status: 200, body: 'hello\n' });
});
