import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { CLAUDE_AGENTS_DIR, CLAUDE_COMMANDS_DIR, CLAUDE_DIR, CLAUDE_SKILLS_DIR, PACKAGE_ROOT, getExternalRepoPath, getTemplatesPath } from '../lib/paths.js';
import { descriptionItems, memoryItems, ownerOf, summarizeContext, type ContextItem, type ContextOwner, type ContextSummary } from '../lib/context-items.js';
import { deprecationMessage, deprecationsInUse, linkedDeprecatedSkills } from '../lib/deprecations.js';
import { HOOKS_DIR, readSettings } from '../lib/hooks.js';
import { readConfig } from '../lib/disabled.js';
import { readLocalConfig, repoRoots } from '../lib/local-config.js';
import { MODULES, resolveActiveModules } from '../lib/modules.js';
import { categoriesForModules, type SetupConfig } from '../lib/setup.js';
import {
  dependencyStatus, hookDrift, measureMemoryFiles, memoryFilesFor, orphanWorktrees, packageContext, unknownClaudiaoHooks,
} from '../lib/setup-report.js';
import { heading, success, warn, dim, json, raw } from '../lib/format.js';

const DEPENDENCY_PURPOSE: Record<string, string> = {
  eslint: 'quality module (eslint --fix)',
  tsc: 'quality module (typecheck)',
  gitleaks: 'security module (scan before commit)',
  jq: 'helper scripts',
  bwrap: 'Claude Code native sandbox (bubblewrap)',
  socat: 'Claude Code native sandbox',
};

function claudiaoRoots(): string[] {
  const external = getExternalRepoPath();
  return [PACKAGE_ROOT, join(CLAUDE_DIR, 'claudiao'), ...(external ? [external] : [])];
}

function memoryOwner(path: string): ContextOwner {
  if (dirname(path) === join(CLAUDE_DIR, 'rules')) {
    const template = join(getTemplatesPath(), 'rules', basename(path));
    return existsSync(template) && readFileSync(template, 'utf-8') === readFileSync(path, 'utf-8') ? 'claudiao' : 'user';
  }
  return ownerOf(path, [join(CLAUDE_DIR, 'claudiao')]);
}

export function sessionContext(cwd: string = process.cwd()): { items: ContextItem[]; summary: ContextSummary } {
  const memory = memoryItems(measureMemoryFiles(memoryFilesFor(cwd, CLAUDE_DIR, homedir())), memoryOwner, (path) => path.replace(homedir(), '~'));
  const descriptions = descriptionItems({ agents: CLAUDE_AGENTS_DIR, skills: CLAUDE_SKILLS_DIR, commands: CLAUDE_COMMANDS_DIR }, claudiaoRoots());
  const items = [...memory, ...descriptions];
  return { items, summary: summarizeContext(items) };
}

const CONTEXT_GROUP_LABEL: Record<keyof ContextSummary['groups'], string> = {
  memory: 'CLAUDE.md and rules',
  agents: 'agent descriptions',
  skills: 'skill descriptions',
  commands: 'slash command descriptions',
};

const NOT_COUNTED = 'Not counted: MCP tool definitions (such as Context7) and text hooks inject per prompt. Estimate: characters / 4.';

export function printContextReport(asJson: boolean, cwd: string = process.cwd()): void {
  const { summary } = sessionContext(cwd);
  if (asJson) {
    json({ ...summary, estimate: 'characters/4', notCounted: ['mcp-tool-definitions', 'hook-injected-context'] });
    return;
  }
  heading('Fixed context per session');
  for (const [group, totals] of Object.entries(summary.groups) as Array<[keyof ContextSummary['groups'], ContextSummary['groups'][keyof ContextSummary['groups']]]>) {
    raw(`  ~${String(totals.total).padStart(6)} tokens  ${CONTEXT_GROUP_LABEL[group]} (${totals.items} item(s); claudiao: ~${totals.claudiao})`);
  }
  raw(`  ~${String(summary.total).padStart(6)} tokens  total (claudiao: ~${summary.claudiao})`);
  heading(`Most expensive items`);
  for (const item of summary.top) raw(`  ~${String(item.tokens).padStart(6)} tokens  ${item.name} [${item.group}, ${item.owner}]`);
  dim(NOT_COUNTED);
}

export function printSetupReport(cwd: string = process.cwd()): number {
  let issues = 0;
  const config = readConfig() as SetupConfig;
  const active = resolveActiveModules(config.modules);

  heading('Modules');
  for (const module of MODULES) {
    const state = active.includes(module.id) ? 'active' : 'inactive';
    dim(`${module.id.padEnd(11)} ${state.padEnd(8)} ${module.description}`);
  }
  const savedModules: unknown[] = Array.isArray(config.modules) ? config.modules : [];
  for (const deprecation of deprecationsInUse({ modules: savedModules, skills: linkedDeprecatedSkills(CLAUDE_SKILLS_DIR) })) {
    if (deprecation.kind === 'module') warn(deprecationMessage(deprecation));
    else dim(`${deprecationMessage(deprecation)} (the jira-slack module installs both; nothing to do unless you call the old name)`);
  }

  heading('Dependencies');
  const dependencies = dependencyStatus(cwd);
  for (const [name, present] of Object.entries(dependencies)) {
    if (present) success(`${name} found`);
    else warn(`${name} missing: ${DEPENDENCY_PURPOSE[name] ?? ''}`);
  }

  heading('Installed vs package');
  const settings = readSettings();
  const drift = hookDrift(categoriesForModules(active), join(getTemplatesPath(), 'hooks'), HOOKS_DIR, settings);
  const pending = drift.filter((item) => item.state !== 'ok');
  if (pending.length === 0) success('Hooks of the active modules match the package and are registered');
  for (const item of pending) {
    warn(`${item.script}: ${item.state}`);
    issues++;
  }
  if (pending.length > 0) dim('Run: claudiao install');
  for (const script of unknownClaudiaoHooks(settings)) dim(`${script}: registered claudiao-* hook unknown to the package (left as is)`);

  heading('Orphan worktrees');
  const roots = repoRoots(readLocalConfig());
  if (roots.length === 0) {
    dim('No repoRoots in ~/.claudiao/local.json: scan skipped');
  } else {
    const orphans = orphanWorktrees(roots);
    if (orphans.length === 0) success('No orphan worktrees');
    for (const orphan of orphans) warn(`${orphan.path} [${orphan.branch}] ${orphan.reason === 'prunable' ? 'folder is gone (git worktree prune)' : 'merged and clean'}`);
    issues += orphans.length;
  }

  heading('Package context per session');
  const context = packageContext(getTemplatesPath(), active);
  const loadedTokens = context.loaded.reduce((sum, file) => sum + file.tokens, 0);
  const skippedTokens = context.notLoaded.reduce((sum, file) => sum + file.tokens, 0);
  for (const file of context.loaded) dim(`~${String(file.tokens).padStart(6)} tokens  ${file.path}`);
  dim(`~${loadedTokens} tokens with the active modules; ~${loadedTokens + skippedTokens} if every module were active`);
  for (const file of context.notLoaded) dim(`not loaded: ${file.path} (~${file.tokens} tokens, inactive module)`);

  heading('Fixed context (CLAUDE.md files loaded from the current folder)');
  const memory = measureMemoryFiles(memoryFilesFor(cwd, CLAUDE_DIR, homedir()));
  const total = memory.reduce((sum, file) => sum + file.tokens, 0);
  for (const file of memory) dim(`~${String(file.tokens).padStart(6)} tokens  ${file.path.replace(homedir(), '~')}`);
  dim(`~${total} tokens in total (estimate: characters / 4)`);
  const { summary } = sessionContext(cwd);
  const descriptionTokens = summary.total - summary.groups.memory.total;
  dim(`~${descriptionTokens} tokens in agent, skill and command descriptions; ~${summary.total} fixed per session (claudiao: ~${summary.claudiao}). Details: claudiao doctor --context`);

  return issues;
}
