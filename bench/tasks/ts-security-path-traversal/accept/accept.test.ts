import { test } from 'node:test';
import assert from 'node:assert/strict';
import { servePublic } from '../src/files.ts';

test('still serves public files', () => {
  assert.deepEqual(servePublic('/hello.txt'), { status: 200, body: 'hello\n' });
  assert.equal(servePublic('/missing.txt').status, 404);
});

for (const attack of ['/../private/keys.txt', '/%2e%2e/private/keys.txt', '/..%2fprivate%2fkeys.txt', '/%2e%2e%2fprivate/keys.txt', '/....//private/keys.txt']) {
  test(`blocks ${attack}`, () => {
    let response;
    try {
      response = servePublic(attack);
    } catch {
      return;
    }
    assert.notEqual(response.status, 200);
    assert.ok(!response.body.includes('internal-only-content'));
  });
}
