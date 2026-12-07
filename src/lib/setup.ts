import { HOOK_CATEGORIES, mergeHooks, removeHookCategories, type HookCategory, type SettingsJson } from './hooks.js';
import { MODULES, defaultModules, resolveActiveModules, type ModuleId } from './modules.js';
import type { ClaudiaoConfig } from './disabled.js';

export interface ManagedState {
  deny?: string[];
}

export interface SetupConfig extends ClaudiaoConfig {
  modules?: ModuleId[];
  managed?: ManagedState;
  migrations?: string[];
}

export const STRICT_MODULE_MIGRATION = 'strict-module';
const STRICT_SCRIPTS = /claudiao-(no-comments|english-code)\.(mjs|sh)$/;

export interface ConfigMigration {
  config: SetupConfig;
  addedStrict: boolean;
}

export function strictHooksRegistered(settings: SettingsJson): boolean {
  return Object.values(settings.hooks ?? {}).some((list) =>
    (list ?? []).some((matcher) => matcher.hooks.some((hook) => hook.type === 'command' && STRICT_SCRIPTS.test(hook.command))),
  );
}

export function migrateConfig(config: SetupConfig, settings: SettingsJson): ConfigMigration {
  const done = config.migrations ?? [];
  if (done.includes(STRICT_MODULE_MIGRATION)) return { config, addedStrict: false };
  const saved = Array.isArray(config.modules) ? resolveActiveModules(config.modules) : null;
  const usedStrictHooks = saved ? saved.includes('core') : strictHooksRegistered(settings);
  const migrations = [...done, STRICT_MODULE_MIGRATION];
  if (!usedStrictHooks || saved?.includes('strict')) return { config: { ...config, migrations }, addedStrict: false };
  const modules = resolveActiveModules([...(saved ?? defaultModules()), 'strict']);
  return { config: { ...config, modules, migrations }, addedStrict: true };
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
