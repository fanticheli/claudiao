#!/usr/bin/env node
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { commandSegments } from './lib/shell.mjs';

const GIT_WORKTREE_ADD = /^\s*(?:\S*\/)?git((?:\s+(?:-C|-c)\s+\S+)*)\s+worktree\s+add\s+(.*)$/s;
const GIT_DIRECTORY_FLAG = /-C\s+(\S+)/;
const OPTIONS_WITH_VALUE = new Set(['-b', '-B', '--reason']);
const LINKED_DEPENDENCY_DIRS = new Set(['node_modules']);

export function stateDirectory() {
  return process.env.CLAUDIAO_STATE_DIR ?? join(homedir(), '.claude', 'state', 'claudiao-worktrees');
}

function tokenize(text) {
  const tokens = [];
  for (const match of text.matchAll(/'([^']*)'|"((?:[^"\\]|\\.)*)"|(\S+)/g)) {
    tokens.push(match[1] ?? match[2] ?? match[3]);
  }
  return tokens;
}

function expandHome(path) {
  if (path === '~') return homedir();
  return path.startsWith('~/') ? join(homedir(), path.slice(2)) : path;
}

function unquote(value) {
  return value.replace(/^['"]|['"]$/g, '');
}

export function worktreeAdditions(command, cwd) {
  const additions = [];
  for (const segment of commandSegments(command)) {
    const match = segment.match(GIT_WORKTREE_ADD);
    if (!match) continue;
    const directoryFlag = (match[1] ?? '').match(GIT_DIRECTORY_FLAG)?.[1];
    const repo = directoryFlag ? resolve(cwd, expandHome(unquote(directoryFlag))) : cwd;
    const tokens = tokenize(match[2]);
    let path = null;
    for (let index = 0; index < tokens.length; index++) {
      const token = tokens[index];
      if (OPTIONS_WITH_VALUE.has(token)) {
        index++;
        continue;
      }
      if (token.startsWith('-')) continue;
      path = token;
      break;
    }
    if (!path) continue;
    const expanded = expandHome(path);
    additions.push({ repo, path: isAbsolute(expanded) ? expanded : resolve(repo, expanded) });
  }
  return additions;
}

function stateFile(sessionId) {
  return join(stateDirectory(), `${String(sessionId).replace(/[^A-Za-z0-9_-]/g, '_')}.json`);
}

export function readState(sessionId) {
  try {
    const parsed = JSON.parse(readFileSync(stateFile(sessionId), 'utf-8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeState(sessionId, entries) {
  mkdirSync(stateDirectory(), { recursive: true });
  writeFileSync(stateFile(sessionId), JSON.stringify(entries, null, 2) + '\n');
}

function git(args) {
  return spawnSync('git', args, { encoding: 'utf-8', timeout: 20_000 });
}

function blockingChanges(path) {
  const status = git(['-C', path, 'status', '--porcelain']);
  if (status.status !== 0) return ['status-indisponivel'];
  return status.stdout
    .split('\n')
    .filter((line) => line.length > 0)
    .filter((line) => {
      const file = line.slice(3).replace(/\/$/, '');
      if (!line.startsWith('?? ') || !LINKED_DEPENDENCY_DIRS.has(file)) return true;
      return !lstatSync(join(path, file)).isSymbolicLink();
    });
}

function isPublished(path) {
  const remotes = git(['-C', path, 'branch', '-r', '--contains', 'HEAD']);
  return remotes.status === 0 && remotes.stdout.trim().length > 0;
}

function removeLinkedDependencies(path) {
  for (const name of LINKED_DEPENDENCY_DIRS) {
    const candidate = join(path, name);
    if (existsSync(candidate) && lstatSync(candidate).isSymbolicLink()) unlinkSync(candidate);
  }
}

export function cleanupWorktree(entry) {
  if (!existsSync(entry.path)) {
    git(['-C', entry.repo, 'worktree', 'prune']);
    return { path: entry.path, outcome: 'pruned' };
  }
  if (blockingChanges(entry.path).length > 0) return { path: entry.path, outcome: 'kept-dirty' };
  if (!isPublished(entry.path)) return { path: entry.path, outcome: 'kept-unpublished' };
  removeLinkedDependencies(entry.path);
  const removal = git(['-C', entry.repo, 'worktree', 'remove', entry.path]);
  return { path: entry.path, outcome: removal.status === 0 ? 'removed' : 'kept-remove-failed' };
}

export function handlePostToolUse(payload) {
  if (payload?.tool_name !== 'Bash' || !payload?.session_id) return null;
  const cwd = typeof payload.cwd === 'string' ? payload.cwd : process.cwd();
  const additions = worktreeAdditions(String(payload?.tool_input?.command ?? ''), cwd).filter((entry) => existsSync(entry.path));
  if (additions.length === 0) return null;
  const known = readState(payload.session_id);
  const merged = [...known, ...additions.filter((entry) => !known.some((item) => item.path === entry.path))];
  writeState(payload.session_id, merged);
  return {
    hookSpecificOutput: {
      hookEventName: 'PostToolUse',
      additionalContext: `[worktree] Registrado para limpeza no fim da sessão (remove se estiver limpo e publicado no remoto): ${additions.map((entry) => entry.path).join(', ')}. Para subagente, prefira o modo worktree nativo, que se limpa sozinho.`,
    },
  };
}

export function handleSessionEnd(payload) {
  if (!payload?.session_id) return [];
  const entries = readState(payload.session_id);
  if (entries.length === 0) return [];
  const results = entries.map(cleanupWorktree);
  rmSync(stateFile(payload.session_id), { force: true });
  return results;
}

function main() {
  let payload;
  try {
    payload = JSON.parse(readFileSync(0, 'utf-8'));
  } catch {
    return;
  }
  if (payload?.hook_event_name === 'SessionEnd') {
    const kept = handleSessionEnd(payload).filter((result) => result.outcome.startsWith('kept'));
    if (kept.length > 0) process.stderr.write(`[worktree] Mantidos: ${kept.map((r) => `${r.path} (${r.outcome})`).join(', ')}\n`);
    return;
  }
  const output = handlePostToolUse(payload);
  if (output) process.stdout.write(JSON.stringify(output));
}

function invokedDirectly() {
  try {
    return fileURLToPath(import.meta.url) === realpathSync(process.argv[1]);
  } catch {
    return false;
  }
}

if (invokedDirectly()) main();
