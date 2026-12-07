import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decide as decideGitleaks, commitDirectory } from '../claudiao-gitleaks.mjs';
import { hasCredentialUrl } from '../claudiao-prompt-credential-guard.mjs';

const HOOKS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('gitleaks hook', () => {
  let sandbox;
  let originalPath;
  beforeEach(() => {
    sandbox = mkdtempSync(join(tmpdir(), 'claudiao-gitleaks-'));
    mkdirSync(join(sandbox, 'bin'));
    originalPath = process.env.PATH;
    process.env.PATH = `${join(sandbox, 'bin')}:/usr/bin:/bin`;
  });
  afterEach(() => {
    process.env.PATH = originalPath;
    rmSync(sandbox, { recursive: true, force: true });
  });

  const fakeGitleaks = (exitCode) => {
    const path = join(sandbox, 'bin', 'gitleaks');
    writeFileSync(path, `#!/bin/sh\necho "Finding: REDACTED in app.ts"\nexit ${exitCode}\n`);
    chmodSync(path, 0o755);
  };
  const commit = (command) => ({ tool_name: 'Bash', cwd: sandbox, tool_input: { command } });

  test('ignores commands that are not git commit', () => {
    fakeGitleaks(1);
    assert.equal(decideGitleaks(commit('git status')), null);
    assert.equal(decideGitleaks(commit('echo "git commit"')), null);
  });

  test('only warns when gitleaks is not installed', () => {
    const output = decideGitleaks(commit('git commit -m "feat: x"'));
    assert.equal(output.hookSpecificOutput.permissionDecision, undefined);
    assert.match(output.systemMessage, /gitleaks não está instalado/);
  });

  test('denies the commit when gitleaks finds a leak', () => {
    fakeGitleaks(1);
    const output = decideGitleaks(commit('git add . && git commit -m "feat: x"'));
    assert.equal(output.hookSpecificOutput.permissionDecision, 'deny');
    assert.match(output.hookSpecificOutput.permissionDecisionReason, /REDACTED/);
  });

  test('allows the commit when gitleaks is clean', () => {
    fakeGitleaks(0);
    assert.equal(decideGitleaks(commit('git commit -m "feat: x"')), null);
  });

  test('scans the directory given with git -C', () => {
    assert.equal(commitDirectory('git -C ../other commit -m x', '/work/repo'), '/work/other');
    assert.equal(commitDirectory('sudo git commit -m x', '/work/repo'), '/work/repo');
  });
});

describe('prompt credential guard', () => {
  test('flags a connection string with a real password', () => {
    assert.equal(hasCredentialUrl('use postgres://app:S3cretValue9@db.example.com:5432/app'), true);
  });

  test('ignores placeholders and env references', () => {
    assert.equal(hasCredentialUrl('postgres://app:<senha>@host/db'), false);
    assert.equal(hasCredentialUrl('postgres://app:${PGPASSWORD}@host/db'), false);
    assert.equal(hasCredentialUrl('postgres://app:****@host/db'), false);
  });

  test('blocks the prompt with exit 2 when run as a hook', () => {
    const result = spawnSync('node', [join(HOOKS_DIR, 'claudiao-prompt-credential-guard.mjs')], {
      input: JSON.stringify({ prompt: 'mysql://root:Abc123456789@localhost/app' }),
      encoding: 'utf-8',
    });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /Credencial detectada/);
  });
});

describe('redact-secrets hook', () => {
  test('masks a secret in the session transcript', () => {
    const sandbox = mkdtempSync(join(tmpdir(), 'claudiao-redact-'));
    try {
      const transcript = join(sandbox, 'session.jsonl');
      writeFileSync(transcript, `${JSON.stringify({ text: 'postgresql://user:Xk9vQ2mLp7RtZ4@host/db' })}\n`);
      const result = spawnSync('node', [join(HOOKS_DIR, 'claudiao-redact-secrets.mjs')], {
        input: JSON.stringify({ transcript_path: transcript }),
        encoding: 'utf-8',
      });
      assert.equal(result.status, 0);
      const content = readFileSync(transcript, 'utf-8');
      assert.doesNotMatch(content, /Xk9vQ2mLp7RtZ4/);
      assert.match(content, /\[REDACTED\]/);
    } finally {
      rmSync(sandbox, { recursive: true, force: true });
    }
  });
});
