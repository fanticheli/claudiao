import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  dependencyStatus, estimateTokens, hookDrift, importsIn, memoryFilesFor, orphanWorktrees, packageContext, parseWorktreeList, unknownClaudiaoHooks,
} from '../setup-report.js';
import { PACKAGE_ROOT } from '../paths.js';
import { defaultModules } from '../modules.js';
import { HOOK_CATEGORIES } from '../hooks.js';
import { parseLocalConfig, repoRoots } from '../local-config.js';

let sandbox = '';

beforeEach(() => {
  sandbox = mkdtempSync(join(tmpdir(), 'claudiao-report-'));
});

afterEach(() => {
  rmSync(sandbox, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf-8' });
  if (result.status !== 0) throw new Error(result.stderr);
  return result.stdout;
}

describe('package context report', () => {
  const templates = join(PACKAGE_ROOT, 'templates');

  it('leaves the jira-slack-flow rule out of the default install', () => {
    const context = packageContext(templates, defaultModules());
    expect(context.loaded.map((file) => file.path)).toEqual(['global-CLAUDE.md', 'rules/code-standards.md']);
    expect(context.notLoaded.map((file) => file.path)).toEqual(['rules/jira-slack-flow.md', 'rules/strict-code.md']);
  });

  it('loads the jira-slack-flow rule when the module is active', () => {
    const context = packageContext(templates, [...defaultModules(), 'jira-slack']);
    expect(context.loaded.map((file) => file.path)).toContain('rules/jira-slack-flow.md');
    expect(context.notLoaded.map((file) => file.path)).toEqual(['rules/strict-code.md']);
  });

  it('keeps the global CLAUDE.md free of the Jira+Slack flow', () => {
    const global = readFileSync(join(templates, 'global-CLAUDE.md'), 'utf-8');
    expect(global).not.toMatch(/fanti-flow|jira-slack-flow|\/bug-close|\/eod/);
  });
});

describe('CLAUDE.md token report', () => {
  it('estimates tokens as characters / 4', () => {
    expect(estimateTokens('a'.repeat(400))).toBe(100);
  });

  it('reads @imports of markdown files but ignores decorators and code fences', () => {
    const text = ['See @docs/guide.md and @~/notes.md', '@Inject(\'Port\')', '```', '@docs/ignored.md', '```'].join('\n');
    expect(importsIn(text)).toEqual(['docs/guide.md', '~/notes.md']);
  });

  it('collects global rules, project CLAUDE.md files and their imports', () => {
    const home = join(sandbox, 'home');
    const claudeDir = join(home, '.claude');
    const project = join(sandbox, 'work', 'app');
    mkdirSync(join(claudeDir, 'rules'), { recursive: true });
    mkdirSync(join(project, 'docs'), { recursive: true });
    writeFileSync(join(claudeDir, 'rules', 'standards.md'), 'rules');
    writeFileSync(join(project, 'CLAUDE.md'), 'project @docs/data.md');
    writeFileSync(join(project, 'docs', 'data.md'), 'data');
    writeFileSync(join(project, 'CLAUDE.local.md'), 'local');
    const files = memoryFilesFor(project, claudeDir, home);
    expect(files).toEqual([
      join(claudeDir, 'rules', 'standards.md'),
      join(project, 'CLAUDE.md'),
      join(project, 'docs', 'data.md'),
      join(project, 'CLAUDE.local.md'),
    ]);
  });
});

describe('dependencies', () => {
  it('reports each dependency and finds eslint/tsc in the project node_modules', () => {
    mkdirSync(join(sandbox, 'node_modules', '.bin'), { recursive: true });
    writeFileSync(join(sandbox, 'node_modules', '.bin', 'tsc'), '');
    const status = dependencyStatus(sandbox, (name) => name === 'jq');
    expect(status).toEqual({ eslint: false, tsc: true, gitleaks: false, jq: true, bwrap: false, socat: false });
  });
});

describe('installed vs package drift', () => {
  it('flags missing, modified and unregistered hook scripts', () => {
    const templates = join(sandbox, 'templates');
    const installed = join(sandbox, 'installed');
    mkdirSync(templates);
    mkdirSync(installed);
    const [first, second, third] = HOOK_CATEGORIES.filter((c) => c.extraEvents === undefined && c.event === 'PreToolUse');
    for (const category of [first, second, third]) writeFileSync(join(templates, category.script), 'v2');
    writeFileSync(join(installed, second.script), 'v1');
    writeFileSync(join(installed, third.script), 'v2');
    const drift = hookDrift([first, second, third], templates, installed, {});
    expect(drift.map((item) => item.state)).toEqual(['missing-file', 'differs', 'not-registered']);
  });

  it('lists claudiao-* hooks the package does not know', () => {
    const settings = { hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command' as const, command: '/x/claudiao-jest-workers.mjs' }] }] } };
    expect(unknownClaudiaoHooks(settings)).toEqual(['claudiao-jest-workers.mjs']);
  });
});

describe('orphan worktrees', () => {
  it('parses git worktree list --porcelain skipping the main checkout', () => {
    const porcelain = 'worktree /r\nHEAD a\nbranch refs/heads/main\n\nworktree /r-wt\nHEAD b\nbranch refs/heads/feat\n\nworktree /tmp/gone\nHEAD c\ndetached\nprunable gitdir file points to non-existent location\n';
    expect(parseWorktreeList(porcelain)).toEqual([
      { path: '/r-wt', head: 'b', branch: 'feat', prunable: false },
      { path: '/tmp/gone', head: 'c', branch: '(detached)', prunable: true },
    ]);
  });

  it('finds merged clean worktrees and prunable ones, and keeps unmerged work out', () => {
    const root = join(sandbox, 'projects');
    mkdirSync(root);
    const remote = join(sandbox, 'remote.git');
    spawnSync('git', ['init', '-q', '--bare', remote]);
    const repo = join(root, 'app');
    spawnSync('git', ['clone', '-q', remote, repo]);
    git(repo, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init');
    git(repo, 'push', '-q', 'origin', 'HEAD:main');
    git(repo, 'remote', 'set-head', 'origin', 'main');
    git(repo, 'worktree', 'add', '-q', '-b', 'merged', join(sandbox, 'wt-merged'), 'HEAD');
    git(repo, 'worktree', 'add', '-q', '-b', 'open', join(sandbox, 'wt-open'), 'HEAD');
    git(join(sandbox, 'wt-open'), '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'wip');
    git(repo, 'worktree', 'add', '-q', '-b', 'gone', join(sandbox, 'wt-gone'), 'HEAD');
    rmSync(join(sandbox, 'wt-gone'), { recursive: true, force: true });

    const orphans = orphanWorktrees([root]).map((orphan) => `${orphan.branch}:${orphan.reason}`).sort();
    expect(orphans).toEqual(['gone:prunable', 'merged:merged-clean']);
  });
});

describe('local config', () => {
  it('expands ~ in repoRoots and rejects non-object files', () => {
    const config = parseLocalConfig('{"repoRoots":["~/projects", 3, ""]}');
    expect(repoRoots(config)).toHaveLength(1);
    expect(repoRoots(config)[0].endsWith('/projects')).toBe(true);
    expect(() => parseLocalConfig('[]')).toThrow();
  });
});
