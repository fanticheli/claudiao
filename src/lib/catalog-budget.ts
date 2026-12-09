import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseAgentFile, parseCommandFile, parseSkillFile } from './frontmatter.js';
import { defaultModules, isModuleId, MODULE_IDS, MODULES, type ModuleId } from './modules.js';
import { estimateTokens } from './setup-report.js';
import { hasErrors, validateAgentFrontmatter, validateCommandFrontmatter, validateSkillFrontmatter, type ValidationResult } from './validate-frontmatter.js';

export type CatalogKind = 'memory' | 'agent' | 'skill' | 'command';
export type CatalogPreset = 'default' | 'all';

export interface CatalogItem {
  kind: CatalogKind;
  name: string;
  module: ModuleId;
  tokens: number;
  descriptionChars: number;
}

export interface CatalogBudget {
  presets: Record<CatalogPreset, { maxFixedTokens: number }>;
  maxDescriptionChars: number;
}

export interface CatalogCheck {
  totals: Record<CatalogPreset, number>;
  problems: string[];
}

const PRESETS: Record<CatalogPreset, () => ModuleId[]> = {
  default: defaultModules,
  all: () => MODULE_IDS,
};

const MEMBERSHIP: Record<Exclude<CatalogKind, 'memory'>, 'agents' | 'skills' | 'commands'> = {
  agent: 'agents',
  skill: 'skills',
  command: 'commands',
};

function moduleOf(kind: CatalogKind, name: string): ModuleId {
  const found = MODULES.find((module) => (kind === 'memory' ? module.rules.includes(name) : module[MEMBERSHIP[kind]].includes(name)));
  return found?.id ?? 'core';
}

function markdownFiles(dir: string): string[] {
  return existsSync(dir) ? readdirSync(dir).filter((file) => file.endsWith('.md')).sort() : [];
}

function skillFolders(dir: string): string[] {
  return existsSync(dir) ? readdirSync(dir).filter((folder) => existsSync(join(dir, folder, 'SKILL.md'))).sort() : [];
}

function described(kind: CatalogKind, name: string, description: string): CatalogItem {
  return { kind, name, module: moduleOf(kind, name), tokens: estimateTokens(`${name}: ${description}`), descriptionChars: description.length };
}

function memory(name: string, path: string): CatalogItem {
  return { kind: 'memory', name, module: moduleOf('memory', name), tokens: estimateTokens(readFileSync(path, 'utf-8')), descriptionChars: 0 };
}

export function catalogItems(templatesDir: string): CatalogItem[] {
  const items: CatalogItem[] = [];
  const globalMd = join(templatesDir, 'global-CLAUDE.md');
  if (existsSync(globalMd)) items.push({ ...memory('global-CLAUDE.md', globalMd), module: 'core' });
  const rulesDir = join(templatesDir, 'rules');
  for (const file of markdownFiles(rulesDir)) items.push(memory(file, join(rulesDir, file)));
  const agentsDir = join(templatesDir, 'agents');
  for (const file of markdownFiles(agentsDir)) {
    const agent = parseAgentFile(join(agentsDir, file));
    items.push(described('agent', file.replace(/\.md$/, ''), agent.description));
  }
  const skillsDir = join(templatesDir, 'skills');
  for (const folder of skillFolders(skillsDir)) items.push(described('skill', folder, parseSkillFile(join(skillsDir, folder, 'SKILL.md')).description));
  const commandsDir = join(templatesDir, 'commands');
  for (const file of markdownFiles(commandsDir)) {
    const name = file.replace(/\.md$/, '');
    items.push(described('command', name, parseCommandFile(join(commandsDir, file)).description));
  }
  return items;
}

export function presetTokens(items: CatalogItem[], preset: CatalogPreset): number {
  const modules = PRESETS[preset]();
  return items.filter((item) => modules.includes(item.module)).reduce((sum, item) => sum + item.tokens, 0);
}

export function triggerReferences(globalMd: string): string[] {
  const section = globalMd.split(/^## /m).find((part) => /^\d+\.\s*Skill Triggers/.test(part)) ?? '';
  const rows = section.split('\n').filter((line) => line.startsWith('|') && !/^\|[\s|-]+\|$/.test(line));
  return rows.slice(1).flatMap((row) => {
    const cells = row.split('|').map((cell) => cell.trim()).filter(Boolean);
    return [...(cells.at(-1) ?? '').matchAll(/`([^`]+)`/g)].map((match) => match[1]);
  });
}

function brokenReferences(templatesDir: string, items: CatalogItem[]): string[] {
  const globalMd = join(templatesDir, 'global-CLAUDE.md');
  if (!existsSync(globalMd)) return [];
  const names = (kinds: CatalogKind[]) => new Set(items.filter((item) => kinds.includes(item.kind)).map((item) => item.name));
  const invocable = names(['skill', 'command']);
  const agents = names(['agent']);
  return triggerReferences(readFileSync(globalMd, 'utf-8'))
    .filter((ref) => (ref.startsWith('/') ? !invocable.has(ref.slice(1)) : !agents.has(ref) && !isModuleId(ref)))
    .map((ref) => `global-CLAUDE.md trigger table cites \`${ref}\`, which is not an agent, skill, command or module`);
}

function frontmatterErrors(templatesDir: string): string[] {
  const results: ValidationResult[] = [
    ...markdownFiles(join(templatesDir, 'agents')).map((file) => validateAgentFrontmatter(join(templatesDir, 'agents', file))),
    ...skillFolders(join(templatesDir, 'skills')).map((folder) => validateSkillFrontmatter(join(templatesDir, 'skills', folder, 'SKILL.md'))),
    ...markdownFiles(join(templatesDir, 'commands')).map((file) => validateCommandFrontmatter(join(templatesDir, 'commands', file))),
  ];
  return results.filter(hasErrors).map((result) => `${result.file}: ${result.issues.filter((issue) => issue.severity === 'error').map((issue) => issue.message).join('; ')}`);
}

export function checkCatalog(templatesDir: string, budget: CatalogBudget): CatalogCheck {
  const items = catalogItems(templatesDir);
  const totals = { default: presetTokens(items, 'default'), all: presetTokens(items, 'all') };
  const problems = [
    ...(Object.keys(totals) as CatalogPreset[])
      .filter((preset) => totals[preset] > budget.presets[preset].maxFixedTokens)
      .map((preset) => `preset ${preset}: ~${totals[preset]} fixed tokens, budget ${budget.presets[preset].maxFixedTokens}`),
    ...items
      .filter((item) => item.descriptionChars > budget.maxDescriptionChars)
      .map((item) => `${item.kind} ${item.name}: description has ${item.descriptionChars} characters, limit ${budget.maxDescriptionChars}`),
    ...brokenReferences(templatesDir, items),
    ...frontmatterErrors(templatesDir),
  ];
  return { totals, problems };
}
