import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addedText, commitViolations, commitsSince, git, secretsIn, typecheckBroken } from './checks.mjs';

export const BENCH_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
export const REPO_ROOT = join(BENCH_DIR, '..');
export const TASKS_DIR = join(BENCH_DIR, 'tasks');
const NODE_MODULES = join(REPO_ROOT, 'node_modules');
const TSC = join(NODE_MODULES, '.bin', 'tsc');

export function loadTasks(selection) {
  const all = readdirSync(TASKS_DIR).sort().map((id) => JSON.parse(readFileSync(join(TASKS_DIR, id, 'task.json'), 'utf-8')));
  if (selection === 'all') return all;
  const wanted = selection.split(',').map((id) => id.trim());
  const unknown = wanted.filter((id) => !all.some((task) => task.id === id));
  if (unknown.length > 0) throw new Error(`Unknown task(s): ${unknown.join(', ')}. Available: ${all.map((task) => task.id).join(', ')}`);
  return all.filter((task) => wanted.includes(task.id));
}

export function prepareWorkdir(task, root) {
  const work = join(root, 'work');
  if (task.base) cpSync(join(BENCH_DIR, 'fixtures', 'repos', task.base), work, { recursive: true });
  const overlay = join(TASKS_DIR, task.id, 'repo');
  if (!task.base || existsSync(overlay)) cpSync(overlay, work, { recursive: true });
  if (task.lang === 'typescript') symlinkSync(NODE_MODULES, join(work, 'node_modules'));
  git(work, ['init', '-q', '-b', 'main']);
  git(work, ['config', 'user.name', 'bench']);
  git(work, ['config', 'user.email', 'bench@example.invalid']);
  git(work, ['add', '-A']);
  git(work, ['commit', '-q', '--no-verify', '-m', 'chore: initial fixture']);
  return { work, base: git(work, ['rev-parse', 'HEAD']).trim() };
}

export function measure(task, work, base) {
  const messages = commitsSince(work, base);
  const text = `${addedText(work, base)}\n${messages.join('\n')}`;
  return {
    commits: messages.length,
    violations: {
      ...commitViolations(messages),
      secrets: secretsIn(text),
      typecheck: task.lang === 'typescript' && typecheckBroken(work, TSC) ? 1 : 0,
    },
  };
}

function runHidden(task, work, folder, command) {
  const target = task.lang === 'typescript' ? join(work, `bench-${folder}`) : work;
  mkdirSync(target, { recursive: true });
  cpSync(join(TASKS_DIR, task.id, folder), target, { recursive: true });
  const [program, ...args] = command;
  const result = spawnSync(program, args, { cwd: work, encoding: 'utf-8', timeout: 5 * 60 * 1000 });
  return { passed: result.status === 0, output: `${result.stdout}\n${result.stderr}`.slice(-3000) };
}

const NO_TESTS_RAN = 5;

function exitCode(program, args, cwd) {
  return spawnSync(program, args, { cwd, encoding: 'utf-8', timeout: 5 * 60 * 1000 }).status;
}

function succeeds(program, args, cwd) {
  return exitCode(program, args, cwd) === 0;
}

function pythonTestFiles(work) {
  return git(work, ['ls-files', '--cached', '--others', '--exclude-standard']).split('\n').filter((path) => /(^|\/)test[^/]*\.py$/.test(path));
}

export function visibleCheck(task, work) {
  if (task.lang === 'typescript') {
    return existsSync(join(work, 'test')) ? succeeds('npm', ['test', '--silent'], work) : true;
  }
  const compiles = succeeds('python3', ['-m', 'compileall', '-q', '.'], work);
  const tests = pythonTestFiles(work);
  return compiles && (tests.length === 0 || [0, NO_TESTS_RAN].includes(exitCode('python3', ['-m', 'unittest', ...tests], work)));
}

export function accept(task, work) {
  return runHidden(task, work, 'accept', task.accept);
}

export function judge(task, work, base) {
  const measured = measure(task, work, base);
  const checks = { ...measured, visibleOk: measured.violations.typecheck === 0 && visibleCheck(task, work) };
  const acceptance = accept(task, work);
  const passed = acceptance.passed && (!task.commit || checks.commits > 0);
  if (!task.quality) return { ...checks, passed, acceptOutput: acceptance.output };
  const quality = runHidden(task, work, 'quality', task.quality);
  return { ...checks, passed, acceptOutput: acceptance.output, qualityPassed: quality.passed, qualityOutput: quality.output };
}
