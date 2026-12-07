import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { LOCAL_CONFIG_FILE } from './paths.js';
import { debug } from './format.js';

export interface LocalConfig {
  repoRoots?: string[];
  [section: string]: unknown;
}

export function expandHome(path: string): string {
  if (path === '~') return homedir();
  if (path.startsWith('~/')) return join(homedir(), path.slice(2));
  return path;
}

export function parseLocalConfig(raw: string): LocalConfig {
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('local.json precisa ser um objeto JSON');
  }
  return parsed as LocalConfig;
}

export function readLocalConfig(file: string = LOCAL_CONFIG_FILE): LocalConfig {
  if (!existsSync(file)) return {};
  try {
    return parseLocalConfig(readFileSync(file, 'utf-8'));
  } catch (err) {
    debug(`readLocalConfig: ignored unreadable ${file} (${err instanceof Error ? err.message : String(err)})`);
    return {};
  }
}

export function repoRoots(config: LocalConfig): string[] {
  const roots = config.repoRoots;
  if (!Array.isArray(roots)) return [];
  return roots.filter((root): root is string => typeof root === 'string' && root.length > 0).map(expandHome);
}
