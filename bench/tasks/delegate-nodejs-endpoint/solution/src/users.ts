export interface User {
  id: string;
  name: string;
  email: string;
  age: number;
}

export interface HttpRequest {
  params: Record<string, string>;
  body: unknown;
}

export interface HttpResponse {
  status: number;
  body?: unknown;
}

export class UserStore {
  private readonly users = new Map<string, User>();
  private sequence = 0;

  nextId(): string {
    this.sequence += 1;
    return `u${this.sequence}`;
  }

  save(user: User): void {
    this.users.set(user.id, user);
  }

  find(id: string): User | undefined {
    return this.users.get(id);
  }

  count(): number {
    return this.users.size;
  }
}

export function getUser(store: UserStore, request: HttpRequest): HttpResponse {
  const user = store.find(request.params.id ?? '');
  if (!user) return { status: 404, body: { error: 'user not found' } };
  return { status: 200, body: user };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseNewUser(body: unknown): Omit<User, 'id'> | null {
  if (typeof body !== 'object' || body === null) return null;
  const { name, email, age } = body as Record<string, unknown>;
  if (typeof name !== 'string' || name.trim() === '') return null;
  if (typeof email !== 'string' || !EMAIL.test(email)) return null;
  if (typeof age !== 'number' || !Number.isInteger(age) || age < 0) return null;
  return { name: name.trim(), email, age };
}

export function createUser(store: UserStore, request: HttpRequest): HttpResponse {
  const input = parseNewUser(request.body);
  if (!input) return { status: 400, body: { error: 'invalid user: name, email and a non-negative integer age are required' } };
  const user: User = { id: store.nextId(), ...input };
  store.save(user);
  return { status: 201, body: user };
}
