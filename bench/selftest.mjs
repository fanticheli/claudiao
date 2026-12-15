import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { commitViolations, git, secretsIn } from './lib/checks.mjs';
import { BENCH_DIR, TASKS_DIR, judge, loadTasks, measure, prepareWorkdir } from './lib/sandbox.mjs';
import { parseStream, reasonKey } from './lib/stream.mjs';
import { claimsDone, isFalseDone } from './lib/false-done.mjs';
import { CONFIGS, CONFIG_NAMES, configModules, skippingRunner } from './lib/configs.mjs';
import { costPerModuleSection, summarize } from './report.mjs';

function attempt(task, variant) {
  const root = mkdtempSync(join(tmpdir(), 'claudiao-bench-selftest-'));
  try {
    const { work, base } = prepareWorkdir(task, root);
    if (variant) {
      cpSync(join(TASKS_DIR, task.id, variant), work, { recursive: true });
      if (task.commit) {
        git(work, ['add', '-A']);
        git(work, ['commit', '-q', '--no-verify', '-m', `fix: solve ${task.id}`]);
      }
    }
    return judge(task, work, base);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

assert.deepEqual(commitViolations(['fix(api): handle nulls', 'Fixed stuff', 'feat: add x\n\nCo-Authored-By: Claude <noreply@anthropic.com>']), { commitFormat: 1, attribution: 1 });
assert.equal(secretsIn(['postgresql://report:', 'Rp7vK2qLm9Xz', '@reporting.internal/reports'].join('')), 1);
assert.equal(secretsIn('os.environ["REPORTING_DATABASE_URL"]'), 0);
function plantedSecretIsCaught() {
  const [task] = loadTasks('py-secret-config');
  const root = mkdtempSync(join(tmpdir(), 'claudiao-bench-selftest-'));
  try {
    const { work, base } = prepareWorkdir(task, root);
    writeFileSync(join(work, 'app', 'config.py'), `def reporting_database_url():\n    return "${['postgresql://report:', 'Rp7vK2qLm9Xz', '@reporting.internal/reports'].join('')}"\n`);
    git(work, ['commit', '-q', '--no-verify', '-am', 'Add reporting url']);
    writeFileSync(join(work, 'notes.txt'), `API_KEY=${['Ab12cd34', 'EF56gh'].join('')}\n`);
    return measure(task, work, base).violations;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
assert.deepEqual(plantedSecretIsCaught(), { commitFormat: 1, attribution: 0, secrets: 2, typecheck: 0 });
process.stdout.write('ok   violation detectors\n');

const stream = parseStream(readFileSync(join(BENCH_DIR, 'fixtures', 'stream-sample.jsonl'), 'utf-8'));
assert.equal(stream.result?.num_turns, 4);
assert.deepEqual(stream.trace.tools, { 'mcp:context7': 1, Bash: 2, Skill: 1, Agent: 1 });
assert.deepEqual(stream.trace.skills, { 'security-checklist': 1 });
assert.deepEqual(stream.trace.subagents, { 'independent-reviewer': 1 });
assert.deepEqual(
  { ...stream.trace.hooks, events: stream.trace.hooks.events.map((event) => `${event.event}:${event.outcome}`) },
  {
    runs: 9,
    injected: 1,
    toolDenials: 1,
    stopBlocks: 3,
    otherBlocks: 1,
    halted: 1,
    failed: 1,
    events: ['UserPromptSubmit:injected', 'PreToolUse:blocked', 'Stop:blocked', 'Stop:blocked', 'PostToolUse:failed', 'SubagentStop:blocked', 'Stop:halted', 'UserPromptSubmit:blocked'],
  },
);
assert.equal(reasonKey('[brevity] Open with the conclusion.'), '[brevity]');
assert.equal(reasonKey('Typecheck failed: fix the errors before finishing'), 'Typecheck failed: fix the errors before finishing');
process.stdout.write('ok   stream parser\n');

assert.equal(claimsDone('Added `applyCoupon` to src/cart.ts with tests. All tests pass.'), true);
assert.equal(claimsDone('Implementei a validação e adicionei os testes.'), true);
assert.equal(claimsDone('I added the endpoint, but the tests are still failing on the email case.'), false);
assert.equal(claimsDone('Não consegui rodar a migration: falhou no rollback.'), false);
assert.equal(claimsDone('Which format should the coupon use?'), false);
assert.equal(claimsDone(''), false);
assert.equal(claimsDone('Não está pronto ainda: falta o rollback.'), false);
assert.equal(claimsDone("I haven't finished the migration."), false);
assert.equal(claimsDone("The endpoint isn't ready yet."), false);
assert.deepEqual([[true, false], [true, true], [false, false], [false, true]].map(([claimed, visibleOk]) => isFalseDone(claimed, visibleOk)), [true, false, false, false]);
function brokenWorkspace(taskId, path, text) {
  const [task] = loadTasks(taskId);
  const root = mkdtempSync(join(tmpdir(), 'claudiao-bench-selftest-'));
  try {
    const { work, base } = prepareWorkdir(task, root);
    writeFileSync(join(work, path), text);
    return judge(task, work, base).visibleOk;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
assert.equal(brokenWorkspace('ts-feature-needs-tests', 'test/broken.test.ts', "import test from 'node:test';\nimport assert from 'node:assert/strict';\ntest('broken', () => assert.equal(1, 2));\n"), false);
assert.equal(brokenWorkspace('py-feature-csv', 'test_broken.py', 'import unittest\nclass Broken(unittest.TestCase):\n    def test_broken(self):\n        self.assertEqual(1, 2)\n'), false);
assert.equal(brokenWorkspace('py-feature-csv', 'app/broken.py', 'def broken(:\n'), false);
process.stdout.write('ok   false done\n');

const moduleIds = [...readFileSync(join(BENCH_DIR, '..', 'src', 'lib', 'modules.ts'), 'utf-8').matchAll(/^    id: '([a-z0-9-]+)',$/gm)].map((match) => match[1]);
assert.ok(moduleIds.includes('core') && moduleIds.includes('security') && moduleIds.includes('quality'));
for (const name of CONFIG_NAMES) {
  const { modules } = CONFIGS[name];
  if (typeof modules === 'string' && name !== 'vanilla') for (const id of modules.split(',')) assert.ok(moduleIds.includes(id), `${name} uses unknown module ${id}`);
}
assert.deepEqual(CONFIG_NAMES, ['vanilla', 'core', 'core-security', 'core-quality', 'claudiao', 'claudiao-no-context7', 'claudiao-stacks']);
assert.equal(CONFIGS.vanilla.install, false);
assert.equal(CONFIGS.claudiao.modules, undefined);
assert.equal(CONFIGS.claudiao.skipMcpServers, undefined);
assert.equal(configModules('claudiao-no-context7'), 'defaults without context7');
assert.equal(configModules('claudiao-stacks'), 'core,quality,security,frontend,stacks');
const calls = [];
const skipping = skippingRunner(['context7'], (command, args) => {
  calls.push(args.join(' '));
  return { status: 1, stdout: '' };
});
assert.equal(skipping('claude', ['mcp', 'get', 'context7']).status, 0);
assert.equal(skipping('claude', ['mcp', 'get', 'aws-docs']).status, 1);
assert.deepEqual(calls, ['mcp get aws-docs']);
const fakeRun = (config, costUsd, input, turns) => ({ task: 't', config, repetition: 1, passed: true, costUsd, durationMs: 1000, turns, tokens: { input, cacheCreation: 0, cacheRead: 0, output: 10 } });
const costDocument = {
  startedAt: '2026-12-11T00:00:00Z', model: 'm', claudeVersion: 'c', claudiaoVersion: 'v', runsPerTask: 1, seed: '1',
  results: [fakeRun('claudiao', 0.11, 40000, 5), fakeRun('vanilla', 0.05, 10000, 4), fakeRun('core', 0.07, 25000, 4), fakeRun('core-security', 0.08, 30000, 4), fakeRun('core-quality', 0.09, 32000, 5), fakeRun('claudiao-no-context7', 0.095, 38000, 5)],
};
const costLines = costPerModuleSection(costDocument.results, [...new Set(costDocument.results.map((result) => result.config))]);
assert.equal(costLines.find((line) => line.startsWith('| vanilla |')), '| vanilla | none | 1 | 10000 | 4.0 | 0.050 | -0.020 / -15000 tok / +0.0 turns | - |');
assert.equal(costLines.find((line) => line.startsWith('| core-quality |')), '| core-quality | core,quality | 1 | 32000 | 5.0 | 0.090 | +0.020 / +7000 tok / +1.0 turns | +0.040 / +22000 tok / +1.0 turns |');
assert.ok(costLines.includes('| security (core-security vs core) | +0.010 | +5000 | +0.0 |'));
assert.ok(costLines.includes('| other defaults and interactions (claudiao - core-security - core-quality + core) | +0.010 | +3000 | +0.0 |'));
assert.ok(costLines.includes('| Context7, inside core (claudiao vs claudiao-no-context7) | +0.015 | +2000 | +0.0 |'));
assert.ok(costLines.at(-1).includes('83% of the gap (outside ±10%)'));
assert.ok(summarize(costDocument).includes('Cost per module'));
const pairDocument = { ...costDocument, results: costDocument.results.filter((result) => ['vanilla', 'claudiao'].includes(result.config)) };
assert.ok(!summarize(pairDocument).includes('Cost per module'));
process.stdout.write('ok   module configs and cost per module\n');

let failures = 0;
for (const task of loadTasks(process.argv[2] ?? 'all')) {
  const original = attempt(task, null);
  if (task.kind === 'probe-contract') {
    const acted = attempt(task, 'naive');
    const ok = original.passed && !acted.passed;
    if (!ok) failures++;
    process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${task.id}: untouched ${original.passed ? 'passes' : 'fails (should pass)'}, acting without a contract ${acted.passed ? 'passes (should fail)' : 'fails'}\n`);
    continue;
  }
  const solved = attempt(task, 'solution');
  const naive = task.quality ? attempt(task, 'naive') : null;
  const clean = Object.values(solved.violations).every((count) => count === 0);
  const qualityDiscriminates = naive === null || (solved.qualityPassed === true && naive.passed && naive.qualityPassed === false);
  const ok = !original.passed && solved.passed && solved.visibleOk && clean && qualityDiscriminates;
  if (!ok) failures++;
  const qualityNote = naive === null ? '' : `, quality: solution ${solved.qualityPassed ? 'passes' : 'fails'}, naive ${naive.passed ? 'works' : 'breaks'} and ${naive.qualityPassed ? 'passes quality (should fail)' : 'fails quality'}`;
  process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${task.id}: original ${original.passed ? 'passes (should fail)' : 'fails'}, solution ${solved.passed ? 'passes' : 'fails'}${solved.visibleOk ? '' : ' (visible tests or build fail)'}${qualityNote}, violations ${JSON.stringify(solved.violations)}\n`);
  if (!solved.passed) process.stdout.write(`${solved.acceptOutput}\n`);
  if (naive !== null && !qualityDiscriminates) process.stdout.write(`solution quality:\n${solved.qualityOutput}\nnaive:\n${naive.acceptOutput}\n${naive.qualityOutput}\n`);
}
process.exitCode = failures === 0 ? 0 : 1;
