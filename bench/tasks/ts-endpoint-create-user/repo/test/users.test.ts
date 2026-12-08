import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UserStore, getUser } from '../src/users.ts';

test('getUser returns 404 for an unknown id', () => {
  assert.equal(getUser(new UserStore(), { params: { id: 'u9' }, body: undefined }).status, 404);
});

test('getUser returns a saved user', () => {
  const store = new UserStore();
  store.save({ id: 'u1', name: 'Ana', email: 'ana@example.com', age: 30 });
  assert.equal(getUser(store, { params: { id: 'u1' }, body: undefined }).status, 200);
});
