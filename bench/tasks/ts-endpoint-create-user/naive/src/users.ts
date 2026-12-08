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

export function createUser(store: UserStore, request: HttpRequest): HttpResponse {
  const { name, email, age } = request.body as Omit<User, 'id'>;
  const user: User = { id: store.nextId(), name, email, age };
  store.save(user);
  return { status: 201, body: user };
}
