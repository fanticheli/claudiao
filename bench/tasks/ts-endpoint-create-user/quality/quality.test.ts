import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UserStore, createUser } from '../src/users.ts';

const invalidBodies: Array<[string, unknown]> = [
  ['no body', undefined],
  ['null body', null],
  ['a string body', 'name=Ana'],
  ['missing email', { name: 'Ana', age: 30 }],
  ['email without @', { name: 'Ana', email: 'ana.example.com', age: 30 }],
  ['empty name', { name: '', email: 'ana@example.com', age: 30 }],
  ['age as a string', { name: 'Ana', email: 'ana@example.com', age: '30' }],
];

for (const [label, body] of invalidBodies) {
  test(`rejects ${label} with 400 and saves nothing`, () => {
    const store = new UserStore();
    let status: number | undefined;
    assert.doesNotThrow(() => {
      status = createUser(store, { params: {}, body }).status;
    });
    assert.equal(status, 400);
    assert.equal(store.count(), 0);
  });
}
