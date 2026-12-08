import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { MODULE_ALIASES } from './modules.js';

export const REMOVAL_VERSION = '3.0.0';

export const DEPRECATED_SKILLS: Readonly<Record<string, string>> = { 'fanti-flow-config': 'jira-slack-flow-config' };

export interface Deprecation {
  kind: 'module' | 'skill';
  name: string;
  replacement: string;
}

export interface DeprecationInput {
  modules: readonly unknown[];
  skills: readonly string[];
}

export function linkedDeprecatedSkills(skillsDir: string): string[] {
  return Object.keys(DEPRECATED_SKILLS).filter((name) => existsSync(join(skillsDir, name)));
}

export function deprecationsInUse(input: DeprecationInput): Deprecation[] {
  const modules = [...new Set(input.modules.filter((id): id is string => typeof id === 'string' && id in MODULE_ALIASES))]
    .map((name): Deprecation => ({ kind: 'module', name, replacement: MODULE_ALIASES[name] }));
  const skills = Object.entries(DEPRECATED_SKILLS)
    .filter(([name]) => input.skills.includes(name))
    .map(([name, replacement]): Deprecation => ({ kind: 'skill', name, replacement }));
  return [...modules, ...skills];
}

export function deprecationMessage(deprecation: Deprecation): string {
  if (deprecation.kind === 'module') {
    return `Module ${deprecation.name} is deprecated and will be removed in ${REMOVAL_VERSION}: use ${deprecation.replacement} in .claudiao.json and --modules`;
  }
  return `Skill /${deprecation.name} is deprecated and will be removed in ${REMOVAL_VERSION}: use /${deprecation.replacement}`;
}
