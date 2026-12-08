import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export interface RedactionPlan {
  text: string;
  count: number;
  kinds: Record<string, number>;
}

export interface Redactor {
  redactText(text: string): RedactionPlan;
  readText(path: string): string | null;
  atomicWrite(path: string, text: string): void;
}

export interface TranscriptFilter {
  since?: Date;
  project?: string;
}

export interface TranscriptScan {
  path: string;
  count: number;
  kinds: Record<string, number>;
}

export const REDACTOR_SCRIPT = 'claudiao-redact-secrets.mjs';
export const ACTIVE_WINDOW_MS = 5 * 60 * 1000;

export async function loadRedactor(hooksDir: string): Promise<Redactor> {
  const module: unknown = await import(pathToFileURL(join(hooksDir, REDACTOR_SCRIPT)).href);
  const candidate = module as Partial<Redactor>;
  if (typeof candidate.redactText !== 'function' || typeof candidate.readText !== 'function' || typeof candidate.atomicWrite !== 'function') {
    throw new Error(`${REDACTOR_SCRIPT} does not export redactText, readText and atomicWrite`);
  }
  return candidate as Redactor;
}

export function projectDirName(projectPath: string): string {
  return resolve(projectPath).replace(/[^A-Za-z0-9]/g, '-');
}

function jsonlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return jsonlFiles(path);
    return entry.isFile() && entry.name.endsWith('.jsonl') ? [path] : [];
  });
}

export function findTranscripts(projectsDir: string, filter: TranscriptFilter = {}): string[] {
  if (!existsSync(projectsDir)) return [];
  const wanted = filter.project === undefined ? null : projectDirName(filter.project);
  return readdirSync(projectsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && (wanted === null || entry.name === wanted))
    .flatMap((entry) => jsonlFiles(join(projectsDir, entry.name)))
    .filter((path) => filter.since === undefined || statSync(path).mtimeMs >= filter.since.getTime())
    .sort();
}

export function isActive(path: string, now: number = Date.now()): boolean {
  return now - statSync(path).mtimeMs < ACTIVE_WINDOW_MS;
}

export function scanTranscript(redactor: Redactor, path: string): TranscriptScan {
  const text = redactor.readText(path);
  if (text === null) return { path, count: 0, kinds: {} };
  const { count, kinds } = redactor.redactText(text);
  return { path, count, kinds };
}

export function applyRedaction(redactor: Redactor, path: string): number {
  const text = redactor.readText(path);
  if (text === null) return 0;
  const plan = redactor.redactText(text);
  if (plan.count > 0) redactor.atomicWrite(path, plan.text);
  return plan.count;
}

export function parseSince(value: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error(`Invalid --since date: ${value} (use YYYY-MM-DD)`);
  return date;
}
