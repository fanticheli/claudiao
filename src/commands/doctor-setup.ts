import { homedir } from 'node:os';
import { join } from 'node:path';
import { CLAUDE_DIR, getTemplatesPath } from '../lib/paths.js';
import { HOOKS_DIR, readSettings } from '../lib/hooks.js';
import { readConfig } from '../lib/disabled.js';
import { readLocalConfig, repoRoots } from '../lib/local-config.js';
import { MODULES, resolveActiveModules } from '../lib/modules.js';
import { categoriesForModules, type SetupConfig } from '../lib/setup.js';
import {
  dependencyStatus, hookDrift, measureMemoryFiles, memoryFilesFor, orphanWorktrees, unknownClaudiaoHooks,
} from '../lib/setup-report.js';
import { heading, success, warn, dim } from '../lib/format.js';

const DEPENDENCY_PURPOSE: Record<string, string> = {
  eslint: 'módulo quality (eslint --fix)',
  tsc: 'módulo quality (typecheck)',
  gitleaks: 'módulo security (varredura antes do commit)',
  jq: 'scripts auxiliares',
  bwrap: 'sandbox nativo do Claude Code (bubblewrap)',
  socat: 'sandbox nativo do Claude Code',
};

export function printSetupReport(cwd: string = process.cwd()): number {
  let issues = 0;
  const config = readConfig() as SetupConfig;
  const active = resolveActiveModules(config.modules);

  heading('Módulos');
  for (const module of MODULES) {
    const state = active.includes(module.id) ? 'ativo' : 'inativo';
    dim(`${module.id.padEnd(11)} ${state.padEnd(8)} ${module.description}`);
  }

  heading('Dependências');
  const dependencies = dependencyStatus(cwd);
  for (const [name, present] of Object.entries(dependencies)) {
    if (present) success(`${name} encontrado`);
    else warn(`${name} ausente: ${DEPENDENCY_PURPOSE[name] ?? ''}`);
  }

  heading('Instalado x pacote');
  const settings = readSettings();
  const drift = hookDrift(categoriesForModules(active), join(getTemplatesPath(), 'hooks'), HOOKS_DIR, settings);
  const pending = drift.filter((item) => item.state !== 'ok');
  if (pending.length === 0) success('Hooks dos módulos ativos iguais ao pacote e registrados');
  for (const item of pending) {
    warn(`${item.script}: ${item.state}`);
    issues++;
  }
  if (pending.length > 0) dim('Rode: claudiao install');
  for (const script of unknownClaudiaoHooks(settings)) dim(`${script}: hook claudiao-* registrado que o pacote não conhece (mantido como está)`);

  heading('Worktrees órfãos');
  const roots = repoRoots(readLocalConfig());
  if (roots.length === 0) {
    dim('Sem repoRoots em ~/.claudiao/local.json: varredura pulada');
  } else {
    const orphans = orphanWorktrees(roots);
    if (orphans.length === 0) success('Nenhum worktree órfão');
    for (const orphan of orphans) warn(`${orphan.path} [${orphan.branch}] ${orphan.reason === 'prunable' ? 'pasta sumiu (git worktree prune)' : 'mergeado e limpo'}`);
    issues += orphans.length;
  }

  heading('Contexto fixo (CLAUDE.md carregados a partir da pasta atual)');
  const memory = measureMemoryFiles(memoryFilesFor(cwd, CLAUDE_DIR, homedir()));
  const total = memory.reduce((sum, file) => sum + file.tokens, 0);
  for (const file of memory) dim(`~${String(file.tokens).padStart(6)} tokens  ${file.path.replace(homedir(), '~')}`);
  dim(`~${total} tokens no total (estimativa: caracteres / 4)`);

  return issues;
}
