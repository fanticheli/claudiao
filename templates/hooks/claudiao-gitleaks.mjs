#!/usr/bin/env node
import { readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { commandSegments } from './lib/shell.mjs';

const GIT_COMMIT = /^\s*(?:\S*\/)?git((?:\s+(?:-C|-c)\s+\S+)*)\s+commit\b/;
const GIT_DIRECTORY_FLAG = /-C\s+(\S+)/;
const TAIL_LINES = 20;
const GITLEAKS_TIMEOUT_MS = 25_000;
const MODERN_ARGS = ['git', '--pre-commit', '--staged', '--redact', '--no-banner', '--exit-code', '1'];
const LEGACY_ARGS = ['protect', '--staged', '--redact', '--no-banner', '--exit-code', '1'];

export function commitDirectory(command, cwd) {
  for (const segment of commandSegments(command)) {
    const match = segment.match(GIT_COMMIT);
    if (!match) continue;
    const directory = (match[1] ?? '').match(GIT_DIRECTORY_FLAG)?.[1];
    if (!directory) return cwd;
    const unquoted = directory.replace(/^['"]|['"]$/g, '');
    return isAbsolute(unquoted) ? unquoted : resolve(cwd, unquoted);
  }
  return null;
}

function tail(text) {
  return text.trimEnd().split('\n').slice(-TAIL_LINES).join('\n');
}

function scan(directory) {
  const options = { cwd: directory, encoding: 'utf-8', timeout: GITLEAKS_TIMEOUT_MS };
  const modern = spawnSync('gitleaks', MODERN_ARGS, options);
  if (modern.error) return modern;
  const unknownCommand = modern.status !== 0 && modern.status !== 1 && /unknown (command|flag)/i.test(modern.stderr ?? '');
  return unknownCommand ? spawnSync('gitleaks', LEGACY_ARGS, options) : modern;
}

function deny(reason) {
  return {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: reason,
    },
  };
}

function notice(message) {
  return {
    systemMessage: message,
    hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: message },
  };
}

export function decide(payload) {
  if (payload?.tool_name !== 'Bash') return null;
  const command = String(payload?.tool_input?.command ?? '');
  const cwd = typeof payload?.cwd === 'string' ? payload.cwd : process.cwd();
  const directory = commitDirectory(command, cwd);
  if (!directory) return null;
  const result = scan(directory);
  if (result.error?.code === 'ENOENT') {
    return notice('[security] gitleaks is not installed: the commit proceeds without a secret scan. Install gitleaks to enable the check.');
  }
  if (result.error) return notice(`[security] gitleaks did not run (${result.error.message}); the commit proceeds without a scan.`);
  if (result.status === 0) return null;
  const output = tail(`${result.stdout ?? ''}${result.stderr ?? ''}`);
  if (result.status === 1) {
    return deny(`[security] BLOCKED: gitleaks found a possible secret in the staged files. Remove the secret from the stage before committing.\n${output}`);
  }
  return notice(`[security] gitleaks exited with code ${result.status}; the commit proceeds without a scan.\n${output}`);
}

function main() {
  let payload;
  try {
    payload = JSON.parse(readFileSync(0, 'utf-8'));
  } catch {
    return;
  }
  const output = decide(payload);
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
