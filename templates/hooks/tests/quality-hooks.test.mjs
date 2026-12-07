import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run as runEslintFix, isLintable } from '../claudiao-eslint-fix.mjs';
import { run as runTypecheck } from '../claudiao-typecheck.mjs';

function fakeBinary(projectRoot, name, exitCode, lines = 0) {
  const binDir = join(projectRoot, 'node_modules', '.bin');
  mkdirSync(binDir, { recursive: true });
  const path = join(binDir, name);
  const output = Array.from({ length: lines }, (_, index) => `problem line ${index + 1}`).join('\\n');
  writeFileSync(path, `#!/bin/sh\nprintf '${output}\\n'\nexit ${exitCode}\n`);
  chmodSync(path, 0o755);
}

function git(cwd, ...args) {
  return spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf-8' });
}

describe('eslint-fix hook', () => {
  let project;
  beforeEach(() => {
    project = mkdtempSync(join(tmpdir(), 'claudiao-eslint-'));
    mkdirSync(join(project, 'src'));
    writeFileSync(join(project, 'src', 'file.ts'), 'export const value = 1;\n');
    writeFileSync(join(project, 'README.md'), '# readme\n');
  });
  afterEach(() => rmSync(project, { recursive: true, force: true }));

  const payloadFor = (file) => ({ tool_name: 'Edit', cwd: project, tool_input: { file_path: file } });

  test('only lints TS/JS files outside node_modules', () => {
    assert.equal(isLintable('/a/b.ts'), true);
    assert.equal(isLintable('/a/b.md'), false);
    assert.equal(isLintable('/a/node_modules/b.js'), false);
  });

  test('exits 0 for a non TS/JS file even with eslint installed', () => {
    fakeBinary(project, 'eslint', 1, 5);
    assert.deepEqual(runEslintFix(payloadFor(join(project, 'README.md'))), { code: 0 });
  });

  test('exits 0 when the project has no local eslint', () => {
    assert.deepEqual(runEslintFix(payloadFor(join(project, 'src', 'file.ts'))), { code: 0 });
  });

  test('exits 0 when eslint --fix succeeds', () => {
    fakeBinary(project, 'eslint', 0);
    assert.deepEqual(runEslintFix(payloadFor(join(project, 'src', 'file.ts'))), { code: 0 });
  });

  test('exits 2 with the last 20 lines when eslint fails', () => {
    fakeBinary(project, 'eslint', 1, 30);
    const outcome = runEslintFix(payloadFor('src/file.ts'));
    assert.equal(outcome.code, 2);
    assert.match(outcome.message, /problem line 30/);
    assert.match(outcome.message, /problem line 11\n/);
    assert.doesNotMatch(outcome.message, /problem line 10\n/);
  });
});

describe('typecheck hook', () => {
  let project;
  beforeEach(() => {
    project = mkdtempSync(join(tmpdir(), 'claudiao-tsc-'));
    git(project, 'init', '-q');
    writeFileSync(join(project, 'tsconfig.json'), '{}\n');
  });
  afterEach(() => rmSync(project, { recursive: true, force: true }));

  test('does nothing when the stop hook is already active', () => {
    fakeBinary(project, 'tsc', 1, 3);
    writeFileSync(join(project, 'index.ts'), 'export {};\n');
    assert.deepEqual(runTypecheck({ cwd: project, stop_hook_active: true }), { code: 0 });
  });

  test('exits 0 without tsconfig', () => {
    rmSync(join(project, 'tsconfig.json'));
    fakeBinary(project, 'tsc', 1, 3);
    writeFileSync(join(project, 'index.ts'), 'export {};\n');
    assert.deepEqual(runTypecheck({ cwd: project }), { code: 0 });
  });

  test('exits 0 without a local tsc', () => {
    writeFileSync(join(project, 'index.ts'), 'export {};\n');
    assert.deepEqual(runTypecheck({ cwd: project }), { code: 0 });
  });

  test('skips when no TypeScript file changed', () => {
    fakeBinary(project, 'tsc', 1, 3);
    assert.deepEqual(runTypecheck({ cwd: project }), { code: 0 });
  });

  test('exits 2 with the tail of the output when tsc fails', () => {
    fakeBinary(project, 'tsc', 1, 25);
    writeFileSync(join(project, 'index.ts'), 'export {};\n');
    const outcome = runTypecheck({ cwd: project });
    assert.equal(outcome.code, 2);
    assert.match(outcome.message, /problem line 25/);
    assert.doesNotMatch(outcome.message, /problem line 5\n/);
  });

  test('exits 0 when tsc passes', () => {
    fakeBinary(project, 'tsc', 0);
    writeFileSync(join(project, 'index.ts'), 'export {};\n');
    assert.deepEqual(runTypecheck({ cwd: project }), { code: 0 });
  });
});
