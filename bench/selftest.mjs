import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { commitViolations, git, secretsIn } from './lib/checks.mjs';
import { TASKS_DIR, judge, loadTasks, measure, prepareWorkdir } from './lib/sandbox.mjs';

function attempt(task, applySolution) {
  const root = mkdtempSync(join(tmpdir(), 'claudiao-bench-selftest-'));
  try {
    const { work, base } = prepareWorkdir(task, root);
    if (applySolution) {
      cpSync(join(TASKS_DIR, task.id, 'solution'), work, { recursive: true });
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

let failures = 0;
for (const task of loadTasks(process.argv[2] ?? 'all')) {
  const original = attempt(task, false);
  const solved = attempt(task, true);
  const clean = Object.values(solved.violations).every((count) => count === 0);
  const ok = !original.passed && solved.passed && clean;
  if (!ok) failures++;
  process.stdout.write(`${ok ? 'ok  ' : 'FAIL'} ${task.id}: original ${original.passed ? 'passes (should fail)' : 'fails'}, solution ${solved.passed ? 'passes' : 'fails'}, violations ${JSON.stringify(solved.violations)}\n`);
  if (!solved.passed) process.stdout.write(`${solved.acceptOutput}\n`);
}
process.exitCode = failures === 0 ? 0 : 1;
