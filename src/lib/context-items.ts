import { existsSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { parseAgentFile, parseCommandFile, parseSkillFile } from './frontmatter.js';
import { estimateTokens } from './setup-report.js';
import { debug } from './format.js';

export type ContextGroup = 'memory' | 'agents' | 'skills' | 'commands';
export type ContextOwner = 'claudiao' | 'user';

export interface ContextItem {
  group: ContextGroup;
  name: string;
  owner: ContextOwner;
  tokens: number;
}

export interface ContextDirs {
  agents: string;
  skills: string;
  commands: string;
}

export interface ContextSummary {
  total: number;
  claudiao: number;
  groups: Record<ContextGroup, { total: number; claudiao: number; items: number }>;
  top: ContextItem[];
}

const GROUPS: ContextGroup[] = ['memory', 'agents', 'skills', 'commands'];
const TOP_ITEMS = 10;

function realPath(path: string): string | null {
  return existsSync(path) ? realpathSync(path) : null;
}

export function ownerOf(path: string, claudiaoRoots: string[]): ContextOwner {
  const target = realPath(path);
  if (target === null) return 'user';
  const roots = claudiaoRoots.map((root) => realPath(root) ?? resolve(root));
  return roots.some((root) => target === root || target.startsWith(`${root}${sep}`)) ? 'claudiao' : 'user';
}

function entries(dir: string): string[] {
  return existsSync(dir) ? readdirSync(dir).sort() : [];
}

function readMeta<T>(parse: (path: string) => T, path: string): T | null {
  try {
    return parse(path);
  } catch (err) {
    debug(`context: skipped ${path}, unreadable frontmatter: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

function describedItem(group: ContextGroup, path: string, name: string, description: string, claudiaoRoots: string[]): ContextItem {
  return { group, name, owner: ownerOf(path, claudiaoRoots), tokens: estimateTokens(`${name}: ${description}`) };
}

export function descriptionItems(dirs: ContextDirs, claudiaoRoots: string[]): ContextItem[] {
  const items: ContextItem[] = [];
  for (const file of entries(dirs.agents).filter((name) => name.endsWith('.md'))) {
    const path = join(dirs.agents, file);
    if (realPath(path) === null) continue;
    const agent = readMeta(parseAgentFile, path);
    if (agent === null) continue;
    items.push(describedItem('agents', path, agent.name || file.replace(/\.md$/, ''), agent.description, claudiaoRoots));
  }
  for (const folder of entries(dirs.skills)) {
    const path = join(dirs.skills, folder);
    const skillFile = join(path, 'SKILL.md');
    if (realPath(path) === null || !statSync(path).isDirectory() || !existsSync(skillFile)) continue;
    const skill = readMeta(parseSkillFile, skillFile);
    if (skill === null) continue;
    items.push(describedItem('skills', path, skill.name || folder, skill.description, claudiaoRoots));
  }
  for (const file of entries(dirs.commands).filter((name) => name.endsWith('.md'))) {
    const path = join(dirs.commands, file);
    if (realPath(path) === null) continue;
    const command = readMeta(parseCommandFile, path);
    if (command === null) continue;
    items.push(describedItem('commands', path, `/${command.name}`, command.description, claudiaoRoots));
  }
  return items;
}

export function memoryItems(files: Array<{ path: string; tokens: number }>, ownerFor: (path: string) => ContextOwner, displayName: (path: string) => string): ContextItem[] {
  return files.map((file) => ({ group: 'memory', name: displayName(file.path), owner: ownerFor(file.path), tokens: file.tokens }));
}

export function summarizeContext(items: ContextItem[]): ContextSummary {
  const groups = Object.fromEntries(GROUPS.map((group) => [group, { total: 0, claudiao: 0, items: 0 }])) as ContextSummary['groups'];
  let total = 0;
  let claudiao = 0;
  for (const item of items) {
    const group = groups[item.group];
    group.total += item.tokens;
    group.items += 1;
    total += item.tokens;
    if (item.owner === 'claudiao') {
      group.claudiao += item.tokens;
      claudiao += item.tokens;
    }
  }
  const top = [...items].sort((left, right) => right.tokens - left.tokens || left.name.localeCompare(right.name)).slice(0, TOP_ITEMS);
  return { total, claudiao, groups, top };
}
