import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { redactTranscripts } from '../redact.js';
import { findTranscripts, parseSince, projectDirName } from '../../lib/redact.js';

const HOOKS_DIR = resolve(__dirname, '..', '..', '..', 'templates', 'hooks');
const NOW = Date.parse('2026-12-07T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

const secret = (...parts: string[]) => parts.join('');
const dbPassword = secret('Xk9vQ2', 'mLp7RtZ4');
const apiKey = secret('Ab12cd34', 'EF56gh');

let root = '';
let projectsDir = '';

function transcript(project: string, name: string, lines: string[], ageMs: number): string {
  const path = join(projectsDir, project, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, lines.map((line) => JSON.stringify({ message: line })).join('\n') + '\n');
  const time = new Date(NOW - ageMs);
  utimesSync(path, time, time);
  return path;
}

function capture(run: () => Promise<unknown>): Promise<string> {
  const lines: string[] = [];
  const collect = (...args: unknown[]) => {
    lines.push(args.map(String).join(' '));
  };
  const spies = [
    vi.spyOn(console, 'log').mockImplementation(collect),
    vi.spyOn(console, 'error').mockImplementation(collect),
    vi.spyOn(console, 'warn').mockImplementation(collect),
  ];
  return run().then(() => lines.join('\n')).finally(() => spies.forEach((spy) => spy.mockRestore()));
}

function run(options: Parameters<typeof redactTranscripts>[0], confirm: () => Promise<boolean> = () => Promise.resolve(true), interactive = true) {
  return redactTranscripts(options, { projectsDir, hooksDir: HOOKS_DIR, confirm, interactive, now: NOW });
}

let leaky = '';
let clean = '';
let subagent = '';

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'claudiao-redact-'));
  projectsDir = join(root, 'projects');
  leaky = transcript('-work-api', 'one.jsonl', [
    `psql postgresql://app:${dbPassword}@db.internal/app`,
    `export SERVICE_API_KEY=${apiKey}`,
    `again ${dbPassword}`,
  ], 3 * DAY);
  clean = transcript('-work-web', 'two.jsonl', ['nothing to see here'], 3 * DAY);
  subagent = transcript('-work-web', join('session', 'subagents', 'agent.jsonl'), [`API_KEY=${apiKey}`], 10 * DAY);
  process.exitCode = undefined;
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  process.exitCode = undefined;
});

describe('claudiao redact', () => {
  it('reports counts by kind in dry-run without printing values or changing files', async () => {
    const before = readFileSync(leaky, 'utf-8');
    const output = await capture(() => run({ dryRun: true }));
    expect(output).toContain('2 distinct secret(s) (connection-url 1, env-secret 1), 3 occurrence(s)');
    expect(output).toContain(join('-work-api', 'one.jsonl'));
    expect(output).not.toContain(dbPassword);
    expect(output).not.toContain(apiKey);
    expect(readFileSync(leaky, 'utf-8')).toBe(before);
  });

  it('redacts every occurrence after confirmation and leaves clean files untouched', async () => {
    const cleanBefore = readFileSync(clean, 'utf-8');
    const summary = await capture(() => run({}));
    expect(summary).toContain('Redacted 4 occurrence(s) in 2 file(s)');
    expect(readFileSync(leaky, 'utf-8')).not.toContain(dbPassword);
    expect(readFileSync(leaky, 'utf-8')).not.toContain(apiKey);
    expect(readFileSync(leaky, 'utf-8')).toContain('[REDACTED]');
    expect(readFileSync(subagent, 'utf-8')).not.toContain(apiKey);
    expect(readFileSync(clean, 'utf-8')).toBe(cleanBefore);
    for (const line of readFileSync(leaky, 'utf-8').trim().split('\n')) expect(() => JSON.parse(line)).not.toThrow();
  });

  it('changes nothing when the confirmation is declined', async () => {
    const before = readFileSync(leaky, 'utf-8');
    const result = await redactTranscripts({}, { projectsDir, hooksDir: HOOKS_DIR, confirm: () => Promise.resolve(false), interactive: true, now: NOW });
    expect(result.redacted).toBe(0);
    expect(readFileSync(leaky, 'utf-8')).toBe(before);
  });

  it('skips the question with --yes and refuses without it outside a terminal', async () => {
    let asked = false;
    const refused = await run({}, () => { asked = true; return Promise.resolve(true); }, false);
    expect(refused.redacted).toBe(0);
    expect(asked).toBe(false);
    expect(process.exitCode).toBe(1);

    const applied = await run({ yes: true }, () => { asked = true; return Promise.resolve(true); }, false);
    expect(applied.redacted).toBe(4);
    expect(asked).toBe(false);
  });

  it('filters by --since and --project', async () => {
    const since = new Date(NOW - 5 * DAY).toISOString().slice(0, 10);
    expect(findTranscripts(projectsDir, { since: parseSince(since) })).toEqual([leaky, clean]);
    expect(findTranscripts(projectsDir, { project: '/work/web' })).toEqual([subagent, clean].sort());
    expect(projectDirName('/home/me/projetos/my.app')).toBe('-home-me-projetos-my-app');
    const result = await run({ yes: true, project: '/work/web' });
    expect(result.redacted).toBe(1);
    expect(readFileSync(leaky, 'utf-8')).toContain(dbPassword);
  });

  it('skips transcripts changed in the last minutes, since their session may be running', async () => {
    const live = transcript('-work-api', 'live.jsonl', [`API_KEY=${apiKey}`], 60 * 1000);
    const result = await run({ yes: true });
    expect(result.skippedActive).toBe(1);
    expect(readFileSync(live, 'utf-8')).toContain(apiKey);
  });

  it('rejects an invalid --since', () => {
    expect(() => parseSince('yesterday-ish')).toThrow('Invalid --since date');
  });
});
