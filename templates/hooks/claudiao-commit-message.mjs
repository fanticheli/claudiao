#!/usr/bin/env node
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { portugueseProseEvidence } from './lib/portuguese.mjs';
import { commandSegments } from './lib/shell.mjs';

const TYPES = ['feat', 'fix', 'refactor', 'chore', 'docs', 'test', 'ci', 'perf', 'style', 'build', 'revert'];
const CONVENTIONAL = new RegExp(`^(${TYPES.join('|')})(\\([\\w\\-./, ]+\\))?!?: \\S`);
const GIT_GENERATED = /^(Merge |Revert "|fixup! |squash! |amend! )/;
const GIT_COMMIT = /^\s*(?:\S*\/)?git(?:\s+(?:-C|-c)\s+\S+)*\s+commit\b/;
const ATTRIBUTION = /co-authored-by:|generated with \[?claude|claude\.ai\/code|claude-session:|🤖/i;

function readPayload() {
  try {
    return JSON.parse(readFileSync(0, 'utf-8'));
  } catch {
    return null;
  }
}

function heredocBody(command) {
  const match = command.match(/<<-?\s*(['"]?)([A-Za-z_][\w]*)\1[^\n]*\n([\s\S]*?)\n[ \t]*\2(?=\s|\)|$)/);
  return match ? match[3] : null;
}

function unquote(value) {
  if (value.startsWith('"') && value.endsWith('"')) return value.slice(1, -1).replace(/\\(["\\$`])/g, '$1');
  if (value.startsWith("'") && value.endsWith("'")) return value.slice(1, -1);
  return value;
}

function inlineMessages(command) {
  const pattern = /(?:^|\s)(?:-[a-zA-Z]*m|--message)(?:\s+|=)("(?:\\.|[^"\\])*"|'[^']*'|\S+)/g;
  return [...command.matchAll(pattern)].map((match) => unquote(match[1]));
}

function fileMessage(command) {
  const match = command.match(/(?:^|\s)(?:-F|--file)(?:\s+|=)("[^"]+"|'[^']+'|\S+)/);
  if (!match) return null;
  const path = unquote(match[1]);
  if (path === '-') return null;
  try {
    return readFileSync(path, 'utf-8');
  } catch {
    return null;
  }
}

export function commitSegment(command) {
  return commandSegments(command).find((segment) => GIT_COMMIT.test(segment)) ?? null;
}

function extractMessage(commitPart) {
  const heredoc = heredocBody(commitPart);
  if (heredoc !== null) return heredoc;
  const inline = inlineMessages(commitPart);
  if (inline.length > 0) return inline.join('\n\n');
  return fileMessage(commitPart);
}

function main() {
  const payload = readPayload();
  if (payload?.tool_name !== 'Bash') return;
  const command = payload?.tool_input?.command;
  if (typeof command !== 'string') return;
  const commitPart = commitSegment(command);
  if (!commitPart) return;

  const message = extractMessage(commitPart);
  if (!message || !message.trim()) return;

  const subject = message.split('\n').map((line) => line.trim()).find(Boolean) ?? '';
  const problems = [];

  if (!GIT_GENERATED.test(subject) && !CONVENTIONAL.test(subject)) {
    problems.push(`subject outside the semantic format: "${subject}" (expected: type(scope): description, types: ${TYPES.join(', ')})`);
  }

  const evidence = portugueseProseEvidence(message);
  if (evidence.length > 0) {
    problems.push(`message in Portuguese: ${evidence.join('; ')}`);
  }

  if (ATTRIBUTION.test(message)) {
    problems.push('AI attribution in the message (Co-Authored-By / Generated with Claude / claude.ai/code / Claude-Session)');
  }

  if (problems.length === 0) return;

  const reason = [
    '[standards] BLOCKED: commit message breaks the global rule (~/.claude/rules/code-standards.md).',
    ...problems.map((problem) => `  - ${problem}`),
    'Commits ALWAYS in English, semantic commit: type(scope): description. Ticket at the end, if any: (ABC-123). No attribution. Do not copy the language of the repo git log.',
    'Example: fix(queue): make the retry queue idempotent',
  ].join('\n');

  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: reason,
    },
  }));
}

function invokedDirectly() {
  try {
    return fileURLToPath(import.meta.url) === realpathSync(process.argv[1]);
  } catch {
    return false;
  }
}

if (invokedDirectly()) main();
