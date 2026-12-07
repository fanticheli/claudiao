#!/usr/bin/env node
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, extname, isAbsolute, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const LINTABLE_EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs']);
const TAIL_LINES = 20;
const ESLINT_TIMEOUT_MS = 50_000;

export function editedFile(payload) {
  const path = payload?.tool_input?.file_path;
  if (typeof path !== 'string' || path === '') return null;
  return isAbsolute(path) ? path : resolve(String(payload.cwd ?? process.cwd()), path);
}

export function isLintable(file) {
  return LINTABLE_EXTENSIONS.has(extname(file).toLowerCase()) && !file.split(/[\\/]/).includes('node_modules');
}

export function findLocalBinary(startDir, binary) {
  let current = startDir;
  while (true) {
    const candidate = join(current, 'node_modules', '.bin', binary);
    if (existsSync(candidate)) return { binary: candidate, projectRoot: current };
    const parent = dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

export function tail(text, lines = TAIL_LINES) {
  return text.trimEnd().split('\n').slice(-lines).join('\n');
}

export function run(payload) {
  const file = editedFile(payload);
  if (!file || !isLintable(file) || !existsSync(file)) return { code: 0 };
  const eslint = findLocalBinary(dirname(file), 'eslint');
  if (!eslint) return { code: 0 };
  const result = spawnSync(eslint.binary, ['--fix', file], {
    cwd: eslint.projectRoot,
    encoding: 'utf-8',
    timeout: ESLINT_TIMEOUT_MS,
  });
  if (result.error) return { code: 0 };
  if (result.status === 0) return { code: 0 };
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  return { code: 2, message: `[quality] eslint encontrou problemas em ${file}:\n${tail(output)}\n` };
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
