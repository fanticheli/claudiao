import { HOOK_CATEGORIES, mergeHooks, removeHookCategories, type HookCategory, type SettingsJson } from './hooks.js';
import { MODULES, type ModuleId } from './modules.js';
import type { ClaudiaoConfig } from './disabled.js';

export interface ManagedState {
  deny?: string[];
}

export interface SetupConfig extends ClaudiaoConfig {
  modules?: ModuleId[];
  managed?: ManagedState;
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
