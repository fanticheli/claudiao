import { join, relative } from 'node:path';
import inquirer from 'inquirer';
import { CLAUDE_PROJECTS_DIR, getTemplatesPath } from '../lib/paths.js';
import {
  applyRedaction,
  findTranscripts,
  isActive,
  loadRedactor,
  parseSince,
  scanTranscript,
  type TranscriptScan,
} from '../lib/redact.js';
import { dim, error, heading, info, raw, success, warn } from '../lib/format.js';

export interface RedactOptions {
  dryRun?: boolean;
  since?: string;
  project?: string;
  yes?: boolean;
}

export interface RedactDependencies {
  projectsDir: string;
  hooksDir: string;
  confirm: (message: string) => Promise<boolean>;
  interactive: boolean;
  now: number;
}

async function askConfirmation(message: string): Promise<boolean> {
  const { proceed } = await inquirer.prompt<{ proceed: boolean }>([{ type: 'confirm', name: 'proceed', message, default: false }]);
  return proceed;
}

function defaultDependencies(): RedactDependencies {
  return {
    projectsDir: CLAUDE_PROJECTS_DIR,
    hooksDir: join(getTemplatesPath(), 'hooks'),
    confirm: askConfirmation,
    interactive: process.stdin.isTTY === true,
    now: Date.now(),
  };
}

function describeKinds(kinds: Record<string, number>): string {
  return Object.entries(kinds)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([kind, count]) => `${kind} ${count}`)
    .join(', ');
}

export interface RedactSummary {
  scanned: number;
  skippedActive: number;
  files: TranscriptScan[];
  redacted: number;
}

export async function redactTranscripts(options: RedactOptions, overrides: Partial<RedactDependencies> = {}): Promise<RedactSummary> {
  const deps = { ...defaultDependencies(), ...overrides };
  const since = options.since === undefined ? undefined : parseSince(options.since);
  const redactor = await loadRedactor(deps.hooksDir);

  const transcripts = findTranscripts(deps.projectsDir, { since, project: options.project });
  const active = transcripts.filter((path) => isActive(path, deps.now));
  const candidates = transcripts.filter((path) => !isActive(path, deps.now));
  const files = candidates.map((path) => scanTranscript(redactor, path)).filter((scan) => scan.count > 0);
  const summary: RedactSummary = { scanned: candidates.length, skippedActive: active.length, files, redacted: 0 };

  heading(`Transcripts in ${deps.projectsDir}`);
  info(`${candidates.length} transcript(s) scanned`);
  if (active.length > 0) dim(`${active.length} transcript(s) changed in the last 5 minutes were skipped: their sessions may still be running`);

  if (files.length === 0) {
    success('No secrets found');
    return summary;
  }

  for (const file of files) {
    const distinct = Object.values(file.kinds).reduce((sum, count) => sum + count, 0);
    raw(`  ${relative(deps.projectsDir, file.path)}: ${distinct} distinct secret(s) (${describeKinds(file.kinds)}), ${file.count} occurrence(s)`);
  }
  const total = files.reduce((sum, file) => sum + file.count, 0);
  warn(`${total} occurrence(s) in ${files.length} file(s)`);

  if (options.dryRun) {
    info('[dry-run] No file was changed. Values are never printed.');
    return summary;
  }

  if (!options.yes) {
    if (!deps.interactive) {
      error('Refusing to change transcripts without confirmation: run in a terminal or pass -y');
      process.exitCode = 1;
      return summary;
    }
    if (!(await deps.confirm(`Replace these ${total} occurrence(s) with [REDACTED]? This cannot be undone.`))) {
      info('Nothing changed');
      return summary;
    }
  }

  for (const file of files) summary.redacted += applyRedaction(redactor, file.path);
  success(`Redacted ${summary.redacted} occurrence(s) in ${files.length} file(s)`);
  return summary;
}
