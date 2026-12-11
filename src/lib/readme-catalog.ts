import { catalogItems, type CatalogKind } from './catalog-budget.js';
import { HOOK_CATEGORIES } from './hooks.js';
import { MODULES } from './modules.js';

export const CATALOG_START = '<!-- catalog:start -->';
export const CATALOG_END = '<!-- catalog:end -->';

export interface CatalogCounts {
  agents: number;
  skills: number;
  commands: number;
  hooks: number;
  modules: number;
}

export function catalogCounts(templatesDir: string): CatalogCounts {
  const items = catalogItems(templatesDir);
  const count = (kind: CatalogKind) => items.filter((item) => item.kind === kind).length;
  return { agents: count('agent'), skills: count('skill'), commands: count('command'), hooks: HOOK_CATEGORIES.length, modules: MODULES.length };
}

export function renderCatalogBlock(counts: CatalogCounts): string {
  return `The package ships ${counts.agents} agents, ${counts.skills} skills, ${counts.commands} slash commands and ${counts.hooks} hooks, organized into ${counts.modules} modules you can turn on and off.`;
}

export function syncReadme(readme: string, block: string): string {
  const start = readme.indexOf(CATALOG_START);
  const end = readme.indexOf(CATALOG_END);
  if (start === -1 || end === -1 || end < start) throw new Error(`README must contain ${CATALOG_START} followed by ${CATALOG_END}`);
  return `${readme.slice(0, start + CATALOG_START.length)}\n${block}\n${readme.slice(end)}`;
}
