import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { descriptionItems, memoryItems, ownerOf, summarizeContext } from '../context-items.js';

let root = '';
let packageRoot = '';
let claudeDir = '';

function write(path: string, text: string): void {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, text);
}

function frontmatter(name: string, description: string): string {
  return `---\nname: ${name}\ndescription: ${description}\n---\n\nBody that Claude Code does not load up front.\n`;
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'claudiao-context-'));
  packageRoot = join(root, 'package');
  claudeDir = join(root, 'claude');
  write(join(packageRoot, 'templates', 'agents', 'reviewer.md'), frontmatter('reviewer', 'Reviews a diff before a pull request. '.repeat(4)));
  write(join(packageRoot, 'templates', 'skills', 'checklist', 'SKILL.md'), frontmatter('checklist', 'Security checklist.'));
  write(join(packageRoot, 'templates', 'commands', 'plan.md'), frontmatter('plan', 'Breaks a feature down.'));
  mkdirSync(join(claudeDir, 'agents'), { recursive: true });
  mkdirSync(join(claudeDir, 'skills'), { recursive: true });
  mkdirSync(join(claudeDir, 'commands'), { recursive: true });
  symlinkSync(join(packageRoot, 'templates', 'agents', 'reviewer.md'), join(claudeDir, 'agents', 'reviewer.md'));
  write(join(claudeDir, 'agents', 'mine.md'), frontmatter('mine', 'My own agent.'));
  symlinkSync(join(root, 'gone.md'), join(claudeDir, 'agents', 'broken.md'));
  symlinkSync(join(packageRoot, 'templates', 'skills', 'checklist'), join(claudeDir, 'skills', 'checklist'));
  mkdirSync(join(claudeDir, 'skills', 'empty'));
  symlinkSync(join(packageRoot, 'templates', 'commands', 'plan.md'), join(claudeDir, 'commands', 'plan.md'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function dirs() {
  return { agents: join(claudeDir, 'agents'), skills: join(claudeDir, 'skills'), commands: join(claudeDir, 'commands') };
}

describe('ownerOf', () => {
  it('credits links into a claudiao root to claudiao and anything else to the user', () => {
    expect(ownerOf(join(claudeDir, 'agents', 'reviewer.md'), [packageRoot])).toBe('claudiao');
    expect(ownerOf(join(claudeDir, 'agents', 'mine.md'), [packageRoot])).toBe('user');
    expect(ownerOf(join(claudeDir, 'agents', 'broken.md'), [packageRoot])).toBe('user');
  });
});

describe('descriptionItems', () => {
  it('measures name and description of agents, skills and commands, skipping broken links, malformed frontmatter and folders without SKILL.md', () => {
    write(join(claudeDir, 'agents', 'malformed.md'), `---\nname: [unclosed ${root}\n---\nBody\n`);
    const items = descriptionItems(dirs(), [packageRoot]);
    expect(items.map((item) => `${item.group}:${item.name}:${item.owner}`)).toEqual([
      'agents:mine:user',
      'agents:reviewer:claudiao',
      'skills:checklist:claudiao',
      'commands:/plan:claudiao',
    ]);
    const reviewer = items.find((item) => item.name === 'reviewer');
    expect(reviewer?.tokens).toBe(Math.ceil(`reviewer: ${'Reviews a diff before a pull request. '.repeat(4).trim()}`.length / 4));
  });
});

describe('summarizeContext', () => {
  it('totals by group and owner and ranks the most expensive items', () => {
    const memory = memoryItems(
      [
        { path: '/home/me/.claude/rules/standards.md', tokens: 500 },
        { path: '/home/me/project/CLAUDE.md', tokens: 900 },
      ],
      (path) => (path.includes('/rules/') ? 'claudiao' : 'user'),
      (path) => path.replace('/home/me', '~'),
    );
    const summary = summarizeContext([...memory, ...descriptionItems(dirs(), [packageRoot])]);
    expect(summary.groups.memory).toEqual({ total: 1400, claudiao: 500, items: 2 });
    expect(summary.groups.agents.items).toBe(2);
    expect(summary.groups.skills.items).toBe(1);
    expect(summary.groups.commands.items).toBe(1);
    expect(summary.total).toBe(Object.values(summary.groups).reduce((sum, group) => sum + group.total, 0));
    expect(summary.claudiao).toBe(Object.values(summary.groups).reduce((sum, group) => sum + group.claudiao, 0));
    expect(summary.top.slice(0, 3).map((item) => item.name)).toEqual(['~/project/CLAUDE.md', '~/.claude/rules/standards.md', 'reviewer']);
    expect(summary.top.length).toBeLessThanOrEqual(10);
  });
});
