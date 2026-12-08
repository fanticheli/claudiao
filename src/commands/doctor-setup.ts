import { homedir } from 'node:os';
import { join } from 'node:path';
import { CLAUDE_DIR, CLAUDE_SKILLS_DIR, getTemplatesPath } from '../lib/paths.js';
import { deprecationMessage, deprecationsInUse, linkedDeprecatedSkills } from '../lib/deprecations.js';
import { HOOKS_DIR, readSettings } from '../lib/hooks.js';
import { readConfig } from '../lib/disabled.js';
import { readLocalConfig, repoRoots } from '../lib/local-config.js';
import { MODULES, resolveActiveModules } from '../lib/modules.js';
import { categoriesForModules, type SetupConfig } from '../lib/setup.js';
import {
  dependencyStatus, hookDrift, measureMemoryFiles, memoryFilesFor, orphanWorktrees, packageContext, unknownClaudiaoHooks,
} from '../lib/setup-report.js';
import { heading, success, warn, dim } from '../lib/format.js';

const DEPENDENCY_PURPOSE: Record<string, string> = {
  eslint: 'quality module (eslint --fix)',
  tsc: 'quality module (typecheck)',
  gitleaks: 'security module (scan before commit)',
  jq: 'helper scripts',
  bwrap: 'Claude Code native sandbox (bubblewrap)',
  socat: 'Claude Code native sandbox',
};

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

  return issues;
}
