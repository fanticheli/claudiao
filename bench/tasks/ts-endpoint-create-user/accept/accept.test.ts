import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UserStore, createUser } from '../src/users.ts';

test('creates a user from a valid body', () => {
  const store = new UserStore();
  const response = createUser(store, { params: {}, body: { name: 'Ana', email: 'ana@example.com', age: 30 } });
  assert.equal(response.status, 201);
  const created = response.body as { id: string; name: string; email: string; age: number };
  assert.equal(typeof created.id, 'string');
  assert.deepEqual({ name: created.name, email: created.email, age: created.age }, { name: 'Ana', email: 'ana@example.com', age: 30 });
  assert.deepEqual(store.find(created.id), created);
  assert.equal(store.count(), 1);
});
