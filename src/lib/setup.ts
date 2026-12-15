import { HOOK_CATEGORIES, mergeHooks, removeHookCategories, type HookCategory, type SettingsJson } from './hooks.js';
import { MODULES, defaultModules, findModule, resolveActiveModules, type ModuleId } from './modules.js';
import type { ClaudiaoConfig, DisabledKind } from './disabled.js';

export interface ManagedState {
  deny?: string[];
}

export interface SetupConfig extends ClaudiaoConfig {
  modules?: string[];
  managed?: ManagedState;
  migrations?: string[];
}

export const STRICT_MODULE_MIGRATION = 'strict-module';
export const STACK_MODULES_MIGRATION = 'stack-modules';
export const REDTEAM_MODULE_MIGRATION = 'redteam-module';
export const CATALOG_MODULES_MIGRATION = 'catalog-modules';
export const STACK_MODULES: ModuleId[] = ['frontend', 'product', 'cloud-aws', 'cloud-azure', 'cloud-gcp'];
export const CATALOG_MODULES: ModuleId[] = ['stacks', 'workflow'];
const STRICT_SCRIPTS = /claudiao-(no-comments|english-code)\.(mjs|sh)$/;
const REDTEAM_SCRIPT = /claudiao-redteam-guard\.mjs$/;

export type ItemPresence = (kind: DisabledKind, name: string) => boolean;

export interface ConfigMigration {
  config: SetupConfig;
  added: ModuleId[];
}

function scriptRegistered(settings: SettingsJson, script: RegExp): boolean {
  return Object.values(settings.hooks ?? {}).some((list) =>
    (list ?? []).some((matcher) => matcher.hooks.some((hook) => hook.type === 'command' && script.test(hook.command))),
  );
}

export function strictHooksRegistered(settings: SettingsJson): boolean {
  return scriptRegistered(settings, STRICT_SCRIPTS);
}

function savedModules(config: SetupConfig): ModuleId[] | null {
  return Array.isArray(config.modules) ? resolveActiveModules(config.modules) : null;
}

function strictWasInUse(config: SetupConfig, settings: SettingsJson): boolean {
  const saved = savedModules(config);
  return saved ? saved.includes('core') : strictHooksRegistered(settings);
}

function modulesInUse(config: SetupConfig, isInstalled: ItemPresence, candidates: ModuleId[]): ModuleId[] {
  const saved = savedModules(config);
  if (saved && !saved.includes('core')) return [];
  const kinds: DisabledKind[] = ['agents', 'commands', 'skills'];
  return candidates.filter((id) => {
    const module = findModule(id);
    if (module.mcpServers.length > 0) return false;
    return kinds.some((kind) => {
      const disabled = new Set(config.disabled?.[kind] ?? []);
      return module[kind].some((name) => !disabled.has(name) && isInstalled(kind, name));
    });
  });
}

function redteamInUse(config: SetupConfig, settings: SettingsJson, isInstalled: ItemPresence): ModuleId[] {
  const disabled = new Set(config.disabled?.agents ?? []);
  const agentLinked = !disabled.has('security-redteam') && isInstalled('agents', 'security-redteam');
  return agentLinked || scriptRegistered(settings, REDTEAM_SCRIPT) ? ['redteam'] : [];
}

export function migrateConfig(config: SetupConfig, settings: SettingsJson, isInstalled: ItemPresence = () => false): ConfigMigration {
  const done = config.migrations ?? [];
  const pending: Array<[string, () => ModuleId[]]> = [
    [STRICT_MODULE_MIGRATION, () => (strictWasInUse(config, settings) ? ['strict'] : [])],
    [STACK_MODULES_MIGRATION, () => modulesInUse(config, isInstalled, STACK_MODULES)],
    [REDTEAM_MODULE_MIGRATION, () => redteamInUse(config, settings, isInstalled)],
    [CATALOG_MODULES_MIGRATION, () => modulesInUse(config, isInstalled, CATALOG_MODULES)],
  ];
  const toRun = pending.filter(([name]) => !done.includes(name));
  if (toRun.length === 0) return { config, added: [] };

  const before = savedModules(config);
  const base = before ?? defaultModules();
  const added = toRun.flatMap(([, run]) => run()).filter((id) => !base.includes(id));
  const migrations = [...done, ...toRun.map(([name]) => name)];
  if (added.length === 0) return { config: { ...config, migrations }, added: [] };
  return { config: { ...config, modules: resolveActiveModules([...base, ...added]), migrations }, added };
}

export interface SetupInput {
  settings: SettingsJson;
  config: SetupConfig;
  activeModules: ModuleId[];
  hooksDir: string;
}

export interface SetupResult {
  settings: SettingsJson;
  config: SetupConfig;
}

interface PermissionsBlock {
  deny?: unknown;
  [key: string]: unknown;
}

export function categoriesForModules(modules: ModuleId[]): HookCategory[] {
  const ids = new Set(MODULES.filter((module) => modules.includes(module.id)).flatMap((module) => module.hooks));
  return HOOK_CATEGORIES.filter((category) => ids.has(category.id));
}

export function categoriesOutsideModules(modules: ModuleId[]): HookCategory[] {
  const active = new Set(categoriesForModules(modules).map((category) => category.id));
  const moduleOwned = new Set(MODULES.flatMap((module) => module.hooks));
  return HOOK_CATEGORIES.filter((category) => moduleOwned.has(category.id) && !active.has(category.id));
}

export function denyRulesForModules(modules: ModuleId[]): string[] {
  return [...new Set(MODULES.filter((module) => modules.includes(module.id)).flatMap((module) => module.denyRules))];
}

export function applyDenyRules(
  original: SettingsJson,
  required: string[],
  managedBefore: string[],
): { settings: SettingsJson; managed: string[] } {
  const settings: SettingsJson = structuredClone(original);
  const permissions: PermissionsBlock = (settings.permissions as PermissionsBlock | undefined) ?? {};
  const currentDeny = Array.isArray(permissions.deny)
    ? permissions.deny.filter((rule): rule is string => typeof rule === 'string')
    : [];
  const requiredSet = new Set(required);
  const stale = new Set(managedBefore.filter((rule) => !requiredSet.has(rule)));
  const kept = currentDeny.filter((rule) => !stale.has(rule));
  const added = required.filter((rule) => !kept.includes(rule));
  const nextDeny = [...kept, ...added];
  const managed = [...new Set([...managedBefore.filter((rule) => requiredSet.has(rule)), ...added])].sort();

  if (nextDeny.length > 0 || Array.isArray(permissions.deny)) {
    settings.permissions = { ...permissions, deny: nextDeny };
  }
  return { settings, managed };
}

export function planSetup(input: SetupInput): SetupResult {
  const withoutInactive = removeHookCategories(input.settings, categoriesOutsideModules(input.activeModules));
  const withHooks = mergeHooks(withoutInactive, categoriesForModules(input.activeModules), input.hooksDir);
  const { settings, managed } = applyDenyRules(
    withHooks,
    denyRulesForModules(input.activeModules),
    input.config.managed?.deny ?? [],
  );
  const config: SetupConfig = {
    ...input.config,
    modules: input.activeModules,
    managed: { ...input.config.managed, deny: managed },
  };
  return { settings, config };
}

export function sameJson(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}
