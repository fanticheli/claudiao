import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { commitViolations, git, secretsIn } from './lib/checks.mjs';
import { BENCH_DIR, TASKS_DIR, judge, loadTasks, measure, prepareWorkdir } from './lib/sandbox.mjs';
import { parseStream, reasonKey } from './lib/stream.mjs';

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

let failures = 0;
for (const task of loadTasks(process.argv[2] ?? 'all')) {
  const original = attempt(task, null);
  const solved = attempt(task, 'solution');
  const naive = task.quality ? attempt(task, 'naive') : null;
  const clean = Object.values(solved.violations).every((count) => count === 0);
  const qualityDiscriminates = naive === null || (solved.qualityPassed === true && naive.passed && naive.qualityPassed === false);
  const ok = !original.passed && solved.passed && clean && qualityDiscriminates;
  if (!ok) failures++;
  const qualityNote = naive === null ? '' : `, quality: solution ${solved.qualityPassed ? 'passes' : 'fails'}, naive ${naive.passed ? 'works' : 'breaks'} and ${naive.qualityPassed ? 'passes quality (should fail)' : 'fails quality'}`;
  process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${task.id}: original ${original.passed ? 'passes (should fail)' : 'fails'}, solution ${solved.passed ? 'passes' : 'fails'}${qualityNote}, violations ${JSON.stringify(solved.violations)}\n`);
  if (!solved.passed) process.stdout.write(`${solved.acceptOutput}\n`);
  if (naive !== null && !qualityDiscriminates) process.stdout.write(`solution quality:\n${solved.qualityOutput}\nnaive:\n${naive.acceptOutput}\n${naive.qualityOutput}\n`);
}
process.exitCode = failures === 0 ? 0 : 1;
