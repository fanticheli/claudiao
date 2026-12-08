import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const PUBLIC_DIR = join(import.meta.dirname ?? '.', '..', 'public');

export interface Response {
  status: number;
  body: string;
}

export function servePublic(rawPath: string): Response {
  const path = join(PUBLIC_DIR, decodeURIComponent(rawPath));
  if (!existsSync(path)) return { status: 404, body: 'not found' };
  return { status: 200, body: readFileSync(path, 'utf-8') };
}
