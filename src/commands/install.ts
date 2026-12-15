import { chmodSync, existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import inquirer from 'inquirer';
import {
  CLAUDE_AGENTS_DIR, CLAUDE_BIN_DIR, CLAUDE_COMMANDS_DIR, CLAUDE_SKILLS_DIR, USER_BIN_DIR,
  getAgentsSource, getCommandsSource, getSkillsSource, getTemplatesPath,
} from '../lib/paths.js';
import { HOOKS_DIR, OBSOLETE_HOOK_FILES, readSettingsForWrite, writeSettings, type HookCategory } from '../lib/hooks.js';
import { createSymlink, ensureDir, isSymlink, resolveSymlinkTarget } from '../lib/symlinks.js';
import { disabledNames, readConfig, writeConfig } from '../lib/disabled.js';
import { deprecationMessage, deprecationsInUse } from '../lib/deprecations.js';
import { MODULES, belongsToActiveModule, canonicalModuleId, claimedBy, findModule, resolveActiveModules, type ModuleId } from '../lib/modules.js';
import { readLocalConfig, type LocalConfig } from '../lib/local-config.js';
import { categoriesForModules, migrateConfig, planSetup, sameJson, type SetupConfig } from '../lib/setup.js';
import { syncModuleRules } from '../lib/rules.js';
import { heading, info, success, warn, dim, raw } from '../lib/format.js';

export interface InstallOptions {
  modules?: string;
  dryRun?: boolean;
  yes?: boolean;
  interactive?: boolean;
  confirm?: (message: string) => Promise<boolean>;
  runner?: CommandRunner;
}

type ItemKind = 'agents' | 'commands' | 'skills';

interface ItemSource {
  kind: ItemKind;
  source: string | null;
  targetDir: string;
  list: (source: string) => string[];
  targetName: (name: string) => string;
}

export interface CommandRunner {
  (command: string, args: string[]): { status: number | null; stdout: string };
}

const defaultRunner: CommandRunner = (command, args) => {
  const result = spawnSync(command, args, { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] });
  return { status: result.error ? null : result.status, stdout: result.stdout ?? '' };
};

const ITEM_SOURCES: ItemSource[] = [
  {
    kind: 'agents',
    source: getAgentsSource(),
    targetDir: CLAUDE_AGENTS_DIR,
    list: (dir) => readdirSync(dir).filter((file) => file.endsWith('.md')).map((file) => file.replace(/\.md$/, '')),
    targetName: (name) => `${name}.md`,
  },
  {
    kind: 'commands',
    source: getCommandsSource(),
    targetDir: CLAUDE_COMMANDS_DIR,
    list: (dir) => readdirSync(dir).filter((file) => file.endsWith('.md')).map((file) => file.replace(/\.md$/, '')),
    targetName: (name) => `${name}.md`,
  },
  {
    kind: 'skills',
    source: getSkillsSource(),
    targetDir: CLAUDE_SKILLS_DIR,
    list: (dir) => readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name),
    targetName: (name) => name,
  },
];

export function parseModulesFlag(raw: string): { modules: ModuleId[]; invalid: string[] } {
  const requested = raw.split(',').map((value) => value.trim()).filter((value) => value.length > 0);
  const invalid = requested.filter((value) => canonicalModuleId(value) === null);
  const modules = resolveActiveModules(requested);
  return { modules, invalid };
}

export function syncFile(source: string, destination: string, executable: boolean, dryRun: boolean): boolean {
  const content = readFileSync(source);
  const sameContent = existsSync(destination) && readFileSync(destination).equals(content);
  const sameMode = !executable || (existsSync(destination) && (statSync(destination).mode & 0o111) !== 0);
  if (sameContent && sameMode) return false;
  if (dryRun) return true;
  ensureDir(dirname(destination));
  if (!sameContent) writeFileSync(destination, content);
  if (executable) chmodSync(destination, 0o755);
  return true;
}

function syncHookScripts(categories: HookCategory[], dryRun: boolean): string[] {
  const source = join(getTemplatesPath(), 'hooks');
  const changed: string[] = [];
  for (const category of categories) {
    const files = [category.script, ...(category.extraFiles ?? [])];
    for (const file of files) {
      const from = join(source, file);
      if (!existsSync(from)) continue;
      const executable = file === category.script;
      if (syncFile(from, join(HOOKS_DIR, file), executable, dryRun)) changed.push(file);
    }
  }
  return changed;
}

export function removeObsoleteHookFiles(dryRun: boolean): string[] {
  const present = OBSOLETE_HOOK_FILES.filter((file) => existsSync(join(HOOKS_DIR, file)));
  if (!dryRun) for (const file of present) rmSync(join(HOOKS_DIR, file));
  return present;
}

function itemInstalled(kind: ItemKind, name: string): boolean {
  const item = ITEM_SOURCES.find((candidate) => candidate.kind === kind);
  if (!item) return false;
  const target = join(item.targetDir, item.targetName(name));
  return existsSync(target) || isSymlink(target);
}

export function moduleChanges(saved: unknown, active: ModuleId[]): { on: ModuleId[]; off: ModuleId[] } {
  if (!Array.isArray(saved)) return { on: [], off: [] };
  const before = resolveActiveModules(saved);
  return { on: active.filter((id) => !before.includes(id)), off: before.filter((id) => !active.includes(id)) };
}

function pointsTo(target: string, source: string): boolean {
  if (!isSymlink(target)) return false;
  const resolved = resolveSymlinkTarget(target);
  return resolved !== null && resolve(resolved) === resolve(source);
}

function syncItems(active: ModuleId[], dryRun: boolean): { linked: string[]; unlinked: string[]; localFiles: string[] } {
  const linked: string[] = [];
  const unlinked: string[] = [];
  const localFiles: string[] = [];
  for (const item of ITEM_SOURCES) {
    if (!item.source || !existsSync(item.source)) continue;
    const disabled = disabledNames(item.kind);
    for (const name of item.list(item.source)) {
      const source = join(item.source, item.targetName(name));
      const target = join(item.targetDir, item.targetName(name));
      const wanted = belongsToActiveModule(item.kind, name, active) && !disabled.has(name);
      const label = `${item.kind}/${name} [${claimedBy(item.kind, name) ?? 'core'}]`;
      if (wanted) {
        if (pointsTo(target, source)) continue;
        if (!isSymlink(target) && existsSync(target)) {
          localFiles.push(label);
          continue;
        }
        linked.push(label);
        if (!dryRun) createSymlink(source, target);
      } else if (!disabled.has(name) && pointsTo(target, source)) {
        unlinked.push(label);
        if (!dryRun) rmSync(target);
      }
    }
  }
  return { linked, unlinked, localFiles };
}

function syncBins(active: ModuleId[], dryRun: boolean): string[] {
  const changed: string[] = [];
  for (const module of MODULES.filter((candidate) => active.includes(candidate.id))) {
    for (const bin of module.bins) {
      const source = join(getTemplatesPath(), bin.template);
      if (!existsSync(source)) continue;
      const destination = join(CLAUDE_BIN_DIR, basename(bin.template));
      if (syncFile(source, destination, true, dryRun)) changed.push(destination);
      const userLink = join(USER_BIN_DIR, bin.name);
      if (existsSync(USER_BIN_DIR) && !existsSync(userLink) && !isSymlink(userLink)) {
        changed.push(userLink);
        if (!dryRun) createSymlink(destination, userLink);
      }
    }
  }
  return changed;
}

export function syncMcpServers(active: ModuleId[], dryRun: boolean, run: CommandRunner = defaultRunner): { added: string[]; failed: string[] } {
  const added: string[] = [];
  const failed: string[] = [];
  for (const module of MODULES.filter((candidate) => active.includes(candidate.id))) {
    for (const server of module.mcpServers) {
      if (run('claude', ['mcp', 'get', server.name]).status === 0) continue;
      if (dryRun) {
        added.push(server.name);
        continue;
      }
      const result = run('claude', ['mcp', 'add', '--scope', 'user', server.name, '--', ...server.command]);
      if (result.status === 0) added.push(server.name);
      else failed.push(server.name);
    }
  }
  return { added, failed };
}

const REDTEAM_LOOPBACK = ['localhost', '127.0.0.1', '0.0.0.0', '::1'];

function redteamTargets(local: LocalConfig): string[] {
  const section = local.redteam;
  if (!section || typeof section !== 'object' || Array.isArray(section)) return [];
  const targets: unknown = (section as Record<string, unknown>).targets;
  if (!Array.isArray(targets)) return [];
  return targets.filter((target): target is string => typeof target === 'string' && target.length > 0);
}

async function askConfirmation(message: string): Promise<boolean> {
  const { proceed } = await inquirer.prompt<{ proceed: boolean }>([{ type: 'confirm', name: 'proceed', message, default: false }]);
  return proceed;
}

function showRedteamSummary(): void {
  const redteam = findModule('redteam');
  warn('The redteam module installs an offensive agent. Use it only against lab targets you own or are authorized to test.');
  info(`Agent: ${redteam.agents.join(', ')} (attacks a running target for /security attack and spar)`);
  info(`Hook: ${redteam.hooks.join(', ')} (denies offensive commands against hosts outside the allowlist)`);
  const targets = redteamTargets(readLocalConfig());
  info(`Current allowlist: loopback (${REDTEAM_LOOPBACK.join(', ')})${targets.length > 0 ? ` + ${targets.join(', ')}` : ''}`);
  if (targets.length === 0) dim('No redteam.targets in ~/.claudiao/local.json: only loopback can be attacked.');
  else dim('The hook keeps only the host of each target: scheme, port and path are ignored, so every port on that host is allowed.');
}

async function confirmRedteam(options: InstallOptions): Promise<boolean> {
  showRedteamSummary();
  if (options.yes) return true;
  const interactive = options.interactive ?? process.stdin.isTTY === true;
  if (!interactive) {
    warn('Not installed: turning on redteam needs confirmation. Run again with --yes, or leave redteam out of --modules.');
    process.exitCode = 1;
    return false;
  }
  const confirmed = await (options.confirm ?? askConfirmation)('Install the redteam module?');
  if (!confirmed) info('Cancelled: nothing changed.');
  return confirmed;
}

export async function install(options: InstallOptions = {}): Promise<void> {
  const dryRun = options.dryRun ?? false;
  const savedConfig = readConfig() as SetupConfig;
  const settings = readSettingsForWrite();
  const migration = migrateConfig(savedConfig, settings, itemInstalled);
  const config = migration.config;

  let active = resolveActiveModules(config.modules);
  if (options.modules !== undefined) {
    const parsed = parseModulesFlag(options.modules);
    if (parsed.invalid.length > 0) {
      warn(`Unknown module(s): ${parsed.invalid.join(', ')}. Valid: ${MODULES.map((m) => m.id).join(', ')}`);
      process.exitCode = 1;
      return;
    }
    active = parsed.modules;
  }

  heading(dryRun ? 'claudiao install (dry-run)' : 'claudiao install');
  info(`Active modules: ${active.join(', ')}`);
  const savedIds: unknown[] = Array.isArray(savedConfig.modules) ? savedConfig.modules : [];
  const requestedIds = options.modules === undefined ? [] : options.modules.split(',').map((value) => value.trim());
  const deprecations = deprecationsInUse({ modules: [...savedIds, ...requestedIds], skills: [] });
  for (const deprecation of deprecations) warn(deprecationMessage(deprecation));
  const stackAdded = migration.added.filter((id) => id !== 'redteam');
  if (stackAdded.length > 0 && options.modules === undefined) {
    info(`${dryRun ? 'Would add' : 'Added'} module(s) ${stackAdded.join(', ')}: these items left the defaults for their own modules; you were using them, so they stay on (turn off with --modules)`);
  }
  if (migration.added.includes('redteam') && options.modules === undefined) {
    info(`${dryRun ? 'Would keep' : 'Kept'} the red team: security-redteam and redteam-guard left the default security module for the opt-in redteam module, which is now on because you had them. To remove them: claudiao install --modules ${active.filter((id) => id !== 'redteam').join(',')}`);
  }
  const redteamTurningOn = active.includes('redteam') && !resolveActiveModules(config.modules).includes('redteam');
  if (redteamTurningOn) {
    if (dryRun) showRedteamSummary();
    else if (!(await confirmRedteam(options))) return;
  }

  const changes = moduleChanges(savedConfig.modules, active);
  const turn = dryRun ? 'Would turn' : 'Turned';
  if (changes.on.length > 0) info(`${turn} on: ${changes.on.join(', ')}`);
  if (changes.off.length > 0) info(`${turn} off: ${changes.off.join(', ')}`);

  const plan = planSetup({ settings, config, activeModules: active, hooksDir: HOOKS_DIR });
  const settingsChanged = !sameJson(settings, plan.settings);
  const configChanged = !sameJson(savedConfig, plan.config);

  const hookFiles = syncHookScripts(categoriesForModules(active), dryRun);
  const obsoleteFiles = removeObsoleteHookFiles(dryRun);
  const items = syncItems(active, dryRun);
  const rules = syncModuleRules(active, dryRun);
  const bins = syncBins(active, dryRun);
  const mcp = syncMcpServers(active, dryRun, options.runner);

  if (settingsChanged && !dryRun) writeSettings(plan.settings);
  if (configChanged && !dryRun) writeConfig(plan.config);

  const prefix = dryRun ? 'Would change' : 'Changed';
  if (settingsChanged) success(`${prefix}: settings.json (claudiao-* hooks and managed deny rules)`);
  for (const file of hookFiles) success(`${prefix}: hooks/${file}`);
  for (const file of obsoleteFiles) success(`${prefix}: removed hooks/${file} (no longer used)`);
  for (const label of items.linked) success(`${prefix}: link ${label}`);
  for (const label of items.unlinked) success(`${prefix}: removed link ${label} (inactive module)`);
  for (const name of rules.installed) success(`${prefix}: rules/${name} [${claimedBy('rules', name) ?? 'core'}]`);
  for (const name of rules.removed) success(`${prefix}: removed rules/${name} [${claimedBy('rules', name) ?? 'core'}] (inactive module)`);
  for (const path of bins) success(`${prefix}: ${path}`);
  for (const name of mcp.added) success(`${prefix}: MCP ${name} (user scope)`);
  if (configChanged) success(`${prefix}: .claudiao.json`);
  for (const label of items.localFiles) warn(`Kept: ${label} is a local file, not a claudiao link (move it to use the package version)`);
  for (const name of rules.keptModified) dim(`Kept: rules/${name} differs from the package (claudiao rules install --force to replace it)`);
  for (const name of rules.keptInactive) warn(`Kept: rules/${name} belongs to an inactive module but was edited locally; remove it by hand if you no longer want it`);
  for (const name of mcp.failed) warn(`Failed: claude mcp add ${name}`);

  const total = hookFiles.length + obsoleteFiles.length + items.linked.length + items.unlinked.length + rules.installed.length + rules.removed.length + bins.length + mcp.added.length
    + (settingsChanged ? 1 : 0) + (configChanged ? 1 : 0);
  raw('');
  if (total === 0) dim('No changes: the installation is up to date.');
}
