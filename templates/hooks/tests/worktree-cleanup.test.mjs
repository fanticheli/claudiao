import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { worktreeAdditions, handlePostToolUse, handleSessionEnd, readState } from '../claudiao-worktree-cleanup.mjs';

function git(cwd, ...args) {
  const result = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf-8' });
  if (result.status !== 0) throw new Error(result.stderr);
  return result.stdout;
}

describe('worktree command parsing', () => {
  test('finds the path after options that take a value', () => {
    assert.deepEqual(worktreeAdditions('git worktree add -b feature/x ../repo-wt-x origin/main', '/work/repo'), [
      { repo: '/work/repo', path: '/work/repo-wt-x' },
    ]);
  });

  test('handles git -C and --detach', () => {
    assert.deepEqual(worktreeAdditions('cd /tmp && git -C /work/repo worktree add --detach /work/wt-y HEAD', '/tmp'), [
      { repo: '/work/repo', path: '/work/wt-y' },
    ]);
  });

  test('ignores other git commands', () => {
    assert.deepEqual(worktreeAdditions('git worktree list && git status', '/work/repo'), []);
  });
});

describe('worktree cleanup lifecycle', () => {
  let sandbox;
  let repo;
  beforeEach(() => {
    sandbox = mkdtempSync(join(tmpdir(), 'claudiao-worktree-'));
    process.env.CLAUDIAO_STATE_DIR = join(sandbox, 'state');
    const remote = join(sandbox, 'remote.git');
    spawnSync('git', ['init', '-q', '--bare', remote]);
    repo = join(sandbox, 'repo');
    spawnSync('git', ['clone', '-q', remote, repo]);
    git(repo, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init');
    git(repo, 'push', '-q', 'origin', 'HEAD');
  });
  afterEach(() => {
    delete process.env.CLAUDIAO_STATE_DIR;
    rmSync(sandbox, { recursive: true, force: true });
  });

  const addWorktree = (name) => {
    const path = join(sandbox, name);
    const command = `git worktree add -b ${name} ${path} HEAD`;
    git(repo, 'worktree', 'add', '-q', '-b', name, path, 'HEAD');
    const output = handlePostToolUse({ tool_name: 'Bash', session_id: 's1', cwd: repo, tool_input: { command } });
    assert.match(output.hookSpecificOutput.additionalContext, /Registrado/);
    return path;
  };

  test('removes a clean, published worktree at session end, even with a linked node_modules', () => {
    const path = addWorktree('wt-clean');
    symlinkSync(sandbox, join(path, 'node_modules'));
    const results = handleSessionEnd({ session_id: 's1' });
    assert.deepEqual(results.map((r) => r.outcome), ['removed']);
    assert.equal(existsSync(path), false);
    assert.deepEqual(readState('s1'), []);
  });

  test('keeps a worktree with uncommitted changes', () => {
    const path = addWorktree('wt-dirty');
    writeFileSync(join(path, 'work.txt'), 'pending\n');
    assert.deepEqual(handleSessionEnd({ session_id: 's1' }).map((r) => r.outcome), ['kept-dirty']);
    assert.equal(existsSync(path), true);
  });

  test('keeps a worktree with commits that were never pushed', () => {
    const path = addWorktree('wt-local');
    git(path, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'local only');
    assert.deepEqual(handleSessionEnd({ session_id: 's1' }).map((r) => r.outcome), ['kept-unpublished']);
    assert.equal(existsSync(path), true);
  });

  test('prunes the registration when the folder is already gone', () => {
    const path = addWorktree('wt-gone');
    rmSync(path, { recursive: true, force: true });
    assert.deepEqual(handleSessionEnd({ session_id: 's1' }).map((r) => r.outcome), ['pruned']);
    assert.doesNotMatch(git(repo, 'worktree', 'list'), /wt-gone/);
  });
});
