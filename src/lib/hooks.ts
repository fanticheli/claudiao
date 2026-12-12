import { existsSync, readFileSync, rmSync, writeFileSync, chmodSync, copyFileSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CLAUDE_DIR, getTemplatesPath } from './paths.js';
import { ensureDir } from './symlinks.js';

export const SETTINGS_FILE = join(CLAUDE_DIR, 'settings.json');
export const HOOKS_DIR = join(CLAUDE_DIR, 'hooks');

export type HookEvent =
  | 'PreToolUse'
  | 'PostToolUse'
  | 'Stop'
  | 'SubagentStop'
  | 'UserPromptSubmit'
  | 'SessionEnd'
  | 'SessionStart'
  | 'PreCompact';

const MATCHER_AWARE_EVENTS: HookEvent[] = ['PreToolUse', 'PostToolUse', 'SessionStart'];

export interface HookCategory {
  id: string;
  name: string;
  description: string;
  script: string;
  /**
   * Tool matcher for PreToolUse/PostToolUse events (e.g. 'Write|Edit').
   * `null` for events that don't use matchers (e.g. Stop).
   */
  matcher: string | null;
  event: HookEvent;
  extraEvents?: HookEvent[];
  extraFiles?: string[];
  timeout?: number;
}

export const DEFAULT_HOOK_TIMEOUT_SECONDS = 5;

export function categoryEvents(category: HookCategory): HookEvent[] {
  return [category.event, ...(category.extraEvents ?? [])];
}

export function matcherForEvent(category: HookCategory, event: HookEvent): string | null {
  return MATCHER_AWARE_EVENTS.includes(event) ? category.matcher : null;
}

export interface ParsedOnlyFlag {
  ok: true;
  categories: HookCategory[];
}
export interface ParsedOnlyFlagError {
  ok: false;
  invalid: string[];
}

/**
 * Parses the `--only a,b,c` CSV flag into a list of HookCategory objects.
 * Trims, lowercases and de-dupes; unknown ids land in `invalid` so the
 * caller can abort with a clear message. Shared by install and uninstall
 * so the two stay in sync.
 */
export function parseOnlyFlag(raw: string): ParsedOnlyFlag | ParsedOnlyFlagError {
  const requested = Array.from(
    new Set(
      raw
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.length > 0),
    ),
  );
  const categories: HookCategory[] = [];
  const invalid: string[] = [];
  for (const id of requested) {
    const cat = HOOK_CATEGORIES.find((c) => c.id === id);
    if (cat) categories.push(cat);
    else invalid.push(id);
  }
  if (invalid.length > 0) return { ok: false, invalid };
  return { ok: true, categories };
}

export const HOOK_CATEGORIES: HookCategory[] = [
  {
    id: 'security',
    name: 'Security reminder',
    description: 'Reminds /security-checklist when editing endpoints, routes, auth',
    script: 'claudiao-security-reminder.mjs',
    matcher: 'Write|Edit',
    event: 'PreToolUse',
  },
  {
    id: 'ui',
    name: 'UI review reminder',
    description: 'Reminds /ui-review-checklist when editing UI components',
    script: 'claudiao-ui-reminder.mjs',
    matcher: 'Write|Edit',
    event: 'PreToolUse',
  },
  {
    id: 'migration',
    name: 'Migration reminder',
    description: 'Reminds zero-downtime patterns when creating or editing SQL migrations',
    script: 'claudiao-migration-reminder.mjs',
    matcher: 'Write|Edit',
    event: 'PreToolUse',
  },
  {
    id: 'no-comments',
    name: 'No-comments enforcer',
    description: 'Blocks Write/Edit that adds comments to source code',
    script: 'claudiao-no-comments.mjs',
    matcher: 'Write|Edit',
    event: 'PreToolUse',
  },
  {
    id: 'commit',
    name: 'Conventional commit reminder',
    description: 'Reminds the conventional commits format on git commit',
    script: 'claudiao-commit-reminder.mjs',
    matcher: 'Bash',
    event: 'PreToolUse',
  },
  {
    id: 'english-code',
    name: 'English-only new files',
    description: 'Blocks a new file whose name or identifiers are in Portuguese',
    script: 'claudiao-english-code.mjs',
    matcher: 'Write|Edit',
    event: 'PreToolUse',
    extraFiles: ['lib/portuguese.mjs'],
  },
  {
    id: 'commit-message',
    name: 'Conventional commit enforcer',
    description: 'Blocks commits outside the semantic format or written in Portuguese',
    script: 'claudiao-commit-message.mjs',
    matcher: 'Bash',
    event: 'PreToolUse',
    extraFiles: ['lib/portuguese.mjs', 'lib/shell.mjs'],
  },
  {
    id: 'credentials',
    name: 'Credential guard',
    description: 'Blocks inline credentials in commands and warns when the prompt carries a secret',
    script: 'claudiao-credentials.mjs',
    matcher: 'Bash',
    event: 'PreToolUse',
    extraEvents: ['UserPromptSubmit'],
    extraFiles: ['lib/shell.mjs', 'lib/token-patterns.mjs'],
  },
  {
    id: 'redteam-guard',
    name: 'Red team target guard',
    description: 'Blocks offensive commands against any host outside the red team allowlist',
    script: 'claudiao-redteam-guard.mjs',
    matcher: 'Bash',
    event: 'PreToolUse',
  },
  {
    id: 'no-attribution',
    name: 'No AI attribution',
    description: 'Blocks AI attribution in commits, PRs, issues, Jira and Slack',
    script: 'claudiao-no-attribution.mjs',
    matcher: 'Bash|mcp__atlassian__.*|mcp__claude_ai_Slack__.*|mcp__claude_ai_Gmail__.*',
    event: 'PreToolUse',
    extraFiles: ['lib/shell.mjs'],
  },
  {
    id: 'review-gate',
    name: 'Independent review gate',
    description: 'Requires an independent-reviewer review before opening a PR with a large diff',
    script: 'claudiao-review-gate.mjs',
    matcher: 'Edit|Write|MultiEdit|NotebookEdit|Bash|Agent|Task',
    event: 'PreToolUse',
    extraEvents: ['SubagentStop', 'UserPromptSubmit'],
    extraFiles: ['lib/shell.mjs'],
    timeout: 15,
  },
  {
    id: 'brevity',
    name: 'Brevity reminder',
    description: 'Reminds on every message: conclusion first, one question, no unexplained jargon or IDs',
    script: 'claudiao-brevity.mjs',
    matcher: null,
    event: 'UserPromptSubmit',
  },
  {
    id: 'compact-recovery',
    name: 'Compaction recovery',
    description: 'Keeps the task contract in the compaction summary and has Claude re-read it right after',
    script: 'claudiao-compact-recovery.mjs',
    matcher: 'compact',
    event: 'SessionStart',
    extraEvents: ['PreCompact'],
  },
  {
    id: 'pr',
    name: 'PR reminder',
    description: 'Reminds /pr-template and /security-checklist when a session with edits ends',
    script: 'claudiao-pr-reminder.mjs',
    matcher: null,
    event: 'Stop',
  },
  {
    id: 'handoff',
    name: 'Handoff reminder',
    description: 'In long sessions, asks Claude for a handoff and tells you to run /clear',
    script: 'claudiao-handoff-reminder.mjs',
    matcher: null,
    event: 'Stop',
  },
  {
    id: 'eslint-fix',
    name: 'ESLint fix on edit',
    description: 'Runs eslint --fix on the edited TS/JS file and returns remaining errors to Claude',
    script: 'claudiao-eslint-fix.mjs',
    matcher: 'Edit|Write|MultiEdit',
    event: 'PostToolUse',
    timeout: 60,
  },
  {
    id: 'typecheck',
    name: 'Typecheck on stop',
    description: 'Runs tsc --noEmit --incremental at the end of the turn when a TS file changed',
    script: 'claudiao-typecheck.mjs',
    matcher: null,
    event: 'Stop',
    timeout: 180,
  },
  {
    id: 'gitleaks',
    name: 'Gitleaks before commit',
    description: 'Runs gitleaks on staged files before git commit; without gitleaks installed, it only warns',
    script: 'claudiao-gitleaks.mjs',
    matcher: 'Bash',
    event: 'PreToolUse',
    extraFiles: ['lib/shell.mjs'],
    timeout: 30,
  },
  {
    id: 'prompt-credential-guard',
    name: 'Prompt credential guard',
    description: 'Blocks prompts with a connection string carrying user:password',
    script: 'claudiao-prompt-credential-guard.mjs',
    matcher: null,
    event: 'UserPromptSubmit',
  },
  {
    id: 'redact-secrets',
    name: 'Transcript secret redaction',
    description: 'At session end, masks secrets written to transcripts and history',
    script: 'claudiao-redact-secrets.mjs',
    matcher: null,
    event: 'SessionEnd',
    extraFiles: ['lib/token-patterns.mjs'],
    timeout: 60,
  },
  {
    id: 'worktree-cleanup',
    name: 'Worktree cleanup',
    description: 'Records the session git worktree add calls and removes clean, pushed worktrees at the end',
    script: 'claudiao-worktree-cleanup.mjs',
    matcher: 'Bash',
    event: 'PostToolUse',
    extraEvents: ['SessionEnd'],
    extraFiles: ['lib/shell.mjs'],
    timeout: 60,
  },
];

const LEGACY_SCRIPT_EXT = '.sh';

export const OBSOLETE_HOOK_FILES = ['claudiao-redact-secrets.py'];

export interface HookEntry {
  type: 'command';
  command: string;
  timeout?: number;
}

export interface HookMatcher {
  matcher?: string;
  hooks: HookEntry[];
}

export interface SettingsJson {
  hooks?: Partial<Record<HookEvent, HookMatcher[]>>;
  [key: string]: unknown;
}

export function isClaudiaoHook(command: string): boolean {
  return command.includes('claudiao-') && (command.endsWith('.mjs') || command.endsWith(LEGACY_SCRIPT_EXT));
}

/**
 * Maps a (possibly legacy .sh) script name back to its HookCategory, so
 * install/uninstall can migrate entries from earlier versions. Returns
 * null if the script is not one of the known categories.
 */
export function findCategoryByScript(scriptPath: string): HookCategory | null {
  return (
    HOOK_CATEGORIES.find((c) => {
      const base = c.script.replace(/\.mjs$/, '');
      return (
        scriptPath.endsWith(c.script) ||
        scriptPath.endsWith(`${base}.sh`)
      );
    }) ?? null
  );
}

export class MalformedSettingsError extends Error {
  constructor() {
    super(
      `${SETTINGS_FILE} exists but contains invalid JSON. ` +
        'Fix (or remove) the file before continuing: overwriting it would erase your settings.',
    );
    this.name = 'MalformedSettingsError';
  }
}

export function readSettings(): SettingsJson {
  if (!existsSync(SETTINGS_FILE)) return {};
  try {
    return JSON.parse(readFileSync(SETTINGS_FILE, 'utf-8')) as SettingsJson;
  } catch {
    // expected: settings.json may be partially written or malformed by
    // another tool. Read-only flows (list, doctor) degrade to empty
    // instead of crashing. Write flows MUST use readSettingsForWrite.
    return {};
  }
}

/**
 * Like readSettings, but for read→modify→write flows: a malformed
 * settings.json aborts with MalformedSettingsError instead of returning
 * `{}` — otherwise the subsequent write would replace the user's entire
 * config (other plugins' hooks, permissions, env) with only claudiao's.
 */
export function readSettingsForWrite(): SettingsJson {
  if (!existsSync(SETTINGS_FILE)) return {};
  try {
    return JSON.parse(readFileSync(SETTINGS_FILE, 'utf-8')) as SettingsJson;
  } catch {
    throw new MalformedSettingsError();
  }
}

export function writeSettings(settings: SettingsJson): void {
  ensureDir(CLAUDE_DIR);
  // Atomic replace: a write interrupted halfway must never leave
  // settings.json truncated. rename() within the same dir is atomic.
  const tmp = `${SETTINGS_FILE}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(settings, null, 2) + '\n');
  renameSync(tmp, SETTINGS_FILE);
}

/**
 * Copies hook scripts from templates/ to ~/.claude/hooks/ and makes them
 * executable. Removes legacy .sh variants for the same category so users
 * upgrading from pre-1.2 don't keep stale shell scripts lying around.
 */
export function copyHookScripts(categories: HookCategory[]): string[] {
  ensureDir(HOOKS_DIR);
  const copied: string[] = [];
  const source = join(getTemplatesPath(), 'hooks');

  for (const cat of categories) {
    const src = join(source, cat.script);
    const dest = join(HOOKS_DIR, cat.script);
    if (!existsSync(src)) continue;
    copyFileSync(src, dest);
    chmodSync(dest, 0o755);
    copied.push(dest);

    for (const extra of cat.extraFiles ?? []) {
      const extraSrc = join(source, extra);
      const extraDest = join(HOOKS_DIR, extra);
      if (!existsSync(extraSrc)) continue;
      ensureDir(dirname(extraDest));
      copyFileSync(extraSrc, extraDest);
      copied.push(extraDest);
    }

    const legacyDest = dest.replace(/\.mjs$/, LEGACY_SCRIPT_EXT);
    if (legacyDest !== dest && existsSync(legacyDest)) {
      rmSync(legacyDest);
    }
  }
  return copied;
}

export function mergeHooksIntoSettings(categories: HookCategory[]): SettingsJson {
  return mergeHooks(readSettingsForWrite(), categories, HOOKS_DIR);
}

function existingTimeouts(settings: SettingsJson): Map<string, number> {
  const timeouts = new Map<string, number>();
  for (const [event, list] of Object.entries(settings.hooks ?? {})) {
    for (const matcher of list ?? []) {
      for (const hook of matcher.hooks) {
        if (hook.type === 'command' && typeof hook.timeout === 'number') {
          timeouts.set(`${event}\u0000${hook.command}`, hook.timeout);
        }
      }
    }
  }
  return timeouts;
}

export function mergeHooks(original: SettingsJson, categories: HookCategory[], hooksDir: string): SettingsJson {
  const settings: SettingsJson = structuredClone(original);
  settings.hooks = settings.hooks ?? {};
  const previousTimeouts = existingTimeouts(settings);

  const categoryScripts = new Set(
    categories.flatMap((c) => [c.script, c.script.replace(/\.mjs$/, '.sh')]),
  );

  const eventsTouched = new Set(categories.flatMap((c) => categoryEvents(c)));
  for (const event of eventsTouched) {
    const list = (settings.hooks[event] ?? []) as HookMatcher[];
    const cleaned: HookMatcher[] = [];
    for (const matcher of list) {
      const kept = matcher.hooks.filter((h) => {
        if (h.type !== 'command') return true;
        if (!isClaudiaoHook(h.command)) return true;
        return !categoryScripts.has(h.command.split('/').pop() ?? '');
      });
      if (kept.length > 0) cleaned.push({ ...matcher, hooks: kept });
    }
    settings.hooks[event] = cleaned;
  }

  for (const cat of categories) {
    const command = join(hooksDir, cat.script);

    for (const event of categoryEvents(cat)) {
      const list = (settings.hooks[event] ?? []) as HookMatcher[];
      const matcher = matcherForEvent(cat, event);
      const timeout = previousTimeouts.get(`${event}\u0000${command}`) ?? cat.timeout ?? DEFAULT_HOOK_TIMEOUT_SECONDS;
      const hook: HookEntry = { type: 'command', command, timeout };

      const existing = list.find((m) =>
        matcher === null ? m.matcher === undefined : m.matcher === matcher,
      );
      if (existing) {
        existing.hooks.push(hook);
      } else {
        const entry: HookMatcher = { hooks: [hook] };
        if (matcher !== null) entry.matcher = matcher;
        list.push(entry);
      }

      settings.hooks[event] = list;
    }
  }

  for (const event of Object.keys(settings.hooks) as Array<keyof NonNullable<SettingsJson['hooks']>>) {
    if ((settings.hooks[event] ?? []).length === 0) delete settings.hooks[event];
  }

  return settings;
}

export function removeHookCategories(original: SettingsJson, categories: HookCategory[]): SettingsJson {
  const settings: SettingsJson = structuredClone(original);
  if (!settings.hooks) return settings;
  const scripts = new Set(categories.map((c) => c.script));
  for (const event of Object.keys(settings.hooks) as Array<keyof NonNullable<SettingsJson['hooks']>>) {
    const filtered: HookMatcher[] = [];
    for (const matcher of settings.hooks[event] ?? []) {
      const kept = matcher.hooks.filter(
        (h) => h.type !== 'command' || !isClaudiaoHook(h.command) || !scripts.has(h.command.split('/').pop() ?? ''),
      );
      if (kept.length > 0) filtered.push({ ...matcher, hooks: kept });
    }
    if (filtered.length > 0) settings.hooks[event] = filtered;
    else delete settings.hooks[event];
  }
  if (Object.keys(settings.hooks).length === 0) delete settings.hooks;
  return settings;
}

/**
 * Fixes up claudiao hook entries whose `matcher` drifted from the
 * current HOOK_CATEGORIES definition. Only touches entries that
 * `isClaudiaoHook` recognizes — user/other-plugin hooks with the same
 * matcher string are never moved. Used on `hooks install` to heal
 * installs from earlier claudiao versions (e.g. 1.2.0 shipped the
 * migration hook with matcher 'Write' instead of 'Write|Edit').
 *
 * Returns the number of claudiao hook entries whose matcher was
 * rewritten to the current canonical value.
 */
export function migrateClaudiaoHookMatchers(): number {
  const settings = readSettingsForWrite();
  if (!settings.hooks) return 0;

  let migrated = 0;

  for (const event of Object.keys(settings.hooks) as Array<keyof NonNullable<SettingsJson['hooks']>>) {
    const list = settings.hooks[event];
    if (!list) continue;

    // Collect claudiao entries that are in the wrong matcher bucket.
    type Move = { command: string; entry: HookEntry; target: HookCategory };
    const moves: Move[] = [];

    for (const matcher of list) {
      for (const h of matcher.hooks) {
        if (h.type !== 'command' || !isClaudiaoHook(h.command)) continue;
        const cat = findCategoryByScript(h.command);
        if (!cat) continue;
        if (cat.event !== event) continue;
        const currentMatcher = matcher.matcher ?? null;
        if (currentMatcher !== cat.matcher) {
          moves.push({ command: h.command, entry: h, target: cat });
        }
      }
    }

    if (moves.length === 0) continue;

    // Drop the stale entries from their current matchers.
    const moveCommands = new Set(moves.map((m) => m.command));
    const filtered: HookMatcher[] = [];
    for (const matcher of list) {
      const kept = matcher.hooks.filter((h) => {
        if (h.type !== 'command') return true;
        return !moveCommands.has(h.command);
      });
      if (kept.length > 0) filtered.push({ ...matcher, hooks: kept });
    }

    // Re-insert under the canonical matcher.
    for (const move of moves) {
      const existing = filtered.find((m) =>
        move.target.matcher === null ? m.matcher === undefined : m.matcher === move.target.matcher,
      );
      if (existing) {
        existing.hooks.push(move.entry);
      } else {
        const entry: HookMatcher = { hooks: [move.entry] };
        if (move.target.matcher !== null) entry.matcher = move.target.matcher;
        filtered.push(entry);
      }
      migrated++;
    }

    if (filtered.length > 0) {
      settings.hooks[event] = filtered;
    } else {
      delete settings.hooks[event];
    }
  }

  if (migrated > 0) {
    if (settings.hooks && Object.keys(settings.hooks).length === 0) delete settings.hooks;
    writeSettings(settings);
  }

  return migrated;
}

/**
 * Removes claudiao-managed hooks from settings.json, preserving other
 * hooks. If `onlyCategories` is provided, removes only those category
 * ids; otherwise removes every claudiao hook.
 */
export function removeClaudiaoHooks(
  onlyCategories?: string[],
): { removedCount: number; categoriesRemoved: string[] } {
  const settings = readSettingsForWrite();
  if (!settings.hooks) return { removedCount: 0, categoriesRemoved: [] };

  const filterSet = onlyCategories && onlyCategories.length > 0 ? new Set(onlyCategories) : null;

  let removedCount = 0;
  const categoriesRemoved = new Set<string>();

  for (const event of Object.keys(settings.hooks) as Array<keyof NonNullable<SettingsJson['hooks']>>) {
    const list = settings.hooks[event];
    if (!list) continue;

    const filtered: HookMatcher[] = [];

    for (const m of list) {
      const kept = m.hooks.filter((h) => {
        if (h.type !== 'command' || !isClaudiaoHook(h.command)) return true;
        const cat = findCategoryByScript(h.command);
        if (filterSet && (!cat || !filterSet.has(cat.id))) return true;
        removedCount++;
        if (cat) categoriesRemoved.add(cat.id);
        return false;
      });

      if (kept.length > 0) {
        filtered.push({ ...m, hooks: kept });
      }
    }

    if (filtered.length > 0) {
      settings.hooks[event] = filtered;
    } else {
      delete settings.hooks[event];
    }
  }

  if (Object.keys(settings.hooks).length === 0) {
    delete settings.hooks;
  }

  writeSettings(settings);
  return { removedCount, categoriesRemoved: Array.from(categoriesRemoved) };
}

/**
 * Lists all claudiao-managed hooks currently active in settings.json.
 */
export function listInstalledHooks(): Array<{ event: string; matcher: string; category: string | null; command: string }> {
  const settings = readSettings();
  if (!settings.hooks) return [];

  const result: Array<{ event: string; matcher: string; category: string | null; command: string }> = [];

  for (const [event, list] of Object.entries(settings.hooks)) {
    if (!list) continue;
    for (const m of list) {
      for (const h of m.hooks) {
        if (h.type === 'command' && isClaudiaoHook(h.command)) {
          const cat = findCategoryByScript(h.command);
          result.push({
            event,
            matcher: m.matcher ?? '',
            category: cat?.id ?? null,
            command: h.command,
          });
        }
      }
    }
  }

  return result;
}
