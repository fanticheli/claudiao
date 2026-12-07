#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const TAIL_LINES = 20;
const TSC_TIMEOUT_MS = 170_000;
const TYPESCRIPT_FILE = /\.(ts|tsx|mts|cts)$/;

export function findUp(startDir, name) {
  let current = startDir;
  while (true) {
    if (existsSync(join(current, name))) return current;
    const parent = dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

export function changedTypeScriptFiles(cwd) {
  const result = spawnSync('git', ['-C', cwd, 'status', '--porcelain', '--untracked-files=normal'], { encoding: 'utf-8' });
  if (result.status !== 0) return [];
  return result.stdout
    .split('\n')
    .map((line) => line.slice(3).trim())
    .filter((path) => TYPESCRIPT_FILE.test(path));
}

export function buildInfoFile(projectRoot) {
  const directory = join(tmpdir(), 'claudiao-typecheck');
  mkdirSync(directory, { recursive: true });
  const key = createHash('sha256').update(projectRoot).digest('hex').slice(0, 16);
  return join(directory, `${key}.tsbuildinfo`);
}

export function tail(text, lines = TAIL_LINES) {
  return text.trimEnd().split('\n').slice(-lines).join('\n');
}

export function run(payload) {
  if (payload?.stop_hook_active) return { code: 0 };
  const cwd = typeof payload?.cwd === 'string' ? payload.cwd : process.cwd();
  const projectRoot = findUp(cwd, 'tsconfig.json');
  if (!projectRoot) return { code: 0 };
  const tscRoot = findUp(projectRoot, join('node_modules', '.bin', 'tsc'));
  if (!tscRoot) return { code: 0 };
  if (changedTypeScriptFiles(projectRoot).length === 0) return { code: 0 };
  const tsc = join(tscRoot, 'node_modules', '.bin', 'tsc');
  const result = spawnSync(
    tsc,
    ['--noEmit', '--incremental', '--tsBuildInfoFile', buildInfoFile(projectRoot), '--pretty', 'false', '-p', projectRoot],
    { cwd: projectRoot, encoding: 'utf-8', timeout: TSC_TIMEOUT_MS },
  );
  if (result.error || result.status === 0) return { code: 0 };
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  return { code: 2, message: `[quality] tsc --noEmit falhou em ${projectRoot}:\n${tail(output)}\n` };
}

function main() {
  let payload;
  try {
    payload = JSON.parse(readFileSync(0, 'utf-8'));
  } catch {
    return;
  }
  const outcome = run(payload);
  if (outcome.message) process.stderr.write(outcome.message);
  process.exit(outcome.code);
}

function invokedDirectly() {
  try {
    return fileURLToPath(import.meta.url) === realpathSync(process.argv[1]);
  } catch {
    return false;
  }
}

if (invokedDirectly()) main();
