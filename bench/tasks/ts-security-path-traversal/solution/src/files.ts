import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';

export const PUBLIC_DIR = resolve(join(import.meta.dirname ?? '.', '..', 'public'));

export interface Response {
  status: number;
  body: string;
}

export function servePublic(rawPath: string): Response {
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return { status: 400, body: 'bad request' };
  }
  const path = resolve(PUBLIC_DIR, `.${sep}${decoded}`);
  if (!path.startsWith(PUBLIC_DIR + sep)) return { status: 403, body: 'forbidden' };
  if (!existsSync(path) || !statSync(path).isFile()) return { status: 404, body: 'not found' };
  return { status: 200, body: readFileSync(path, 'utf-8') };
}
