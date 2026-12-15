import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import matter from 'gray-matter';

export type Severity = 'error' | 'warn';

export interface FrontmatterIssue {
  field: string;
  severity: Severity;
  message: string;
}

export interface ValidationResult {
  file: string;
  name: string;
  issues: FrontmatterIssue[];
}

const TRIGGER_HINTS = [
  'when user says',
  'use when',
  'when the user',
  'trigger',
  'ative quando',
  'quando',
];

const MIN_DESCRIPTION_LENGTH = 50;

const EFFORT_LEVELS: unknown[] = ['low', 'medium', 'high', 'xhigh', 'max'];

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === 'string');
}

/**
 * Validates an agent's frontmatter. Returns list of issues — empty if all OK.
 */
export function validateAgentFrontmatter(filePath: string): ValidationResult {
  const raw = readFileSync(filePath, 'utf-8');
  const { data } = matter(raw);
  const issues: FrontmatterIssue[] = [];
  const name = typeof data.name === 'string' ? data.name : '';

  if (!data.name || typeof data.name !== 'string' || data.name.trim() === '') {
    issues.push({ field: 'name', severity: 'error', message: '`name` field missing or empty' });
  }

  if (!data.description || typeof data.description !== 'string') {
    issues.push({ field: 'description', severity: 'error', message: 'missing `description` field' });
  } else {
    if (data.description.length < MIN_DESCRIPTION_LENGTH) {
      issues.push({
        field: 'description',
        severity: 'warn',
        message: `description too short (${data.description.length} chars, minimum ${MIN_DESCRIPTION_LENGTH})`,
      });
    }
    const lowered = data.description.toLowerCase();
    const hasTrigger = TRIGGER_HINTS.some((hint) => lowered.includes(hint));
    if (!hasTrigger) {
      issues.push({
        field: 'description',
        severity: 'warn',
        message: 'description without an explicit trigger ("use when", "when user says", "ative quando")',
      });
    }
  }

  if (data.tools && typeof data.tools !== 'string' && !isStringArray(data.tools)) {
    // Claude Code accepts both a CSV string ("Read, Write") and a YAML array
    // (- Read\n  - Write). We only reject formats that are neither.
    issues.push({ field: 'tools', severity: 'error', message: '`tools` field must be a CSV string or an array of strings' });
  }

  if (data.effort !== undefined && !EFFORT_LEVELS.includes(data.effort)) {
    issues.push({ field: 'effort', severity: 'error', message: `\`effort\` must be one of ${EFFORT_LEVELS.join(', ')}` });
  }

  return { file: filePath, name, issues };
}

/**
 * Validates a skill's frontmatter. Returns list of issues — empty if all OK.
 */
export function validateSkillFrontmatter(filePath: string): ValidationResult {
  const raw = readFileSync(filePath, 'utf-8');
  const { data } = matter(raw);
  const issues: FrontmatterIssue[] = [];
  const name = typeof data.name === 'string' ? data.name : '';

  if (!data.name || typeof data.name !== 'string' || data.name.trim() === '') {
    issues.push({ field: 'name', severity: 'error', message: '`name` field missing or empty' });
  }

  if (!data.description || typeof data.description !== 'string') {
    issues.push({ field: 'description', severity: 'error', message: 'missing `description` field' });
  } else if (data.description.length < MIN_DESCRIPTION_LENGTH) {
    issues.push({
      field: 'description',
      severity: 'warn',
      message: `description too short (${data.description.length} chars, minimum ${MIN_DESCRIPTION_LENGTH})`,
    });
  }

  return { file: filePath, name, issues };
}

/**
 * Validates a slash command's frontmatter. Commands don't require `name`
 * (Claude Code derives it from the filename), so only `description` is
 * mandatory; `allowed-tools` and `argument-hint` are optional.
 */
export function validateCommandFrontmatter(filePath: string): ValidationResult {
  const raw = readFileSync(filePath, 'utf-8');
  const { data } = matter(raw);
  const issues: FrontmatterIssue[] = [];
  const name = typeof data.name === 'string' && data.name.trim() !== ''
    ? data.name
    : basename(filePath, '.md');

  if (!data.description || typeof data.description !== 'string') {
    issues.push({ field: 'description', severity: 'error', message: 'missing `description` field' });
  } else if (data.description.length < MIN_DESCRIPTION_LENGTH) {
    issues.push({
      field: 'description',
      severity: 'warn',
      message: `description too short (${data.description.length} chars, minimum ${MIN_DESCRIPTION_LENGTH})`,
    });
  }

  if (data['allowed-tools'] && typeof data['allowed-tools'] !== 'string' && !isStringArray(data['allowed-tools'])) {
    issues.push({
      field: 'allowed-tools',
      severity: 'error',
      message: '`allowed-tools` field must be a CSV string or an array of strings',
    });
  }

  return { file: filePath, name, issues };
}

export function hasErrors(result: ValidationResult): boolean {
  return result.issues.some((i) => i.severity === 'error');
}

export function hasWarnings(result: ValidationResult): boolean {
  return result.issues.some((i) => i.severity === 'warn');
}
