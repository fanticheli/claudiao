#!/usr/bin/env node
// claudiao-managed hook — PR reminder (closes the workflow loop)
// claudiao-hook-id: pr-reminder
// claudiao-hook-version: 1.0.0
// Triggers: reminds /pr-template and /security-checklist when a session with edits ends.
// Cross-platform (Node.js). Does NOT block. Only reminds.

import { readFileSync } from 'node:fs';

let payload;
try {
  payload = JSON.parse(readFileSync(0, 'utf-8'));
} catch {
  // Empty/malformed stdin: does not break the user's flow.
  process.stdout.write(JSON.stringify({ continue: true }));
  process.exit(0);
}

const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);

/**
 * Decides whether the session had relevant edit work.
 * Returns true when the reminder should fire, false when it should stay quiet.
 *
 * Strategy:
 *  1. If the payload exposes tool_use_count, honor it (0 = read-only, >0 = edits).
 *  2. If the payload exposes edit_count or an explicit has_edits, honor it.
 *  3. If transcript_path is readable, scan the JSONL for Edit/Write tool_use.
 *  4. No signal at all: fall back to "remind" (an acceptable false positive:
 *     an extra reminder is better than silence in a long session).
 */
function shouldRemind(p) {
  if (p && typeof p === 'object') {
    if (typeof p.tool_use_count === 'number') return p.tool_use_count > 0;
    if (typeof p.edit_count === 'number') return p.edit_count > 0;
    if (typeof p.has_edits === 'boolean') return p.has_edits;

    if (typeof p.transcript_path === 'string' && p.transcript_path.length > 0) {
      try {
        const content = readFileSync(p.transcript_path, 'utf-8');
        const lines = content.split('\n');
        for (const line of lines) {
          if (line.length === 0) continue;
          try {
            const entry = JSON.parse(line);
            const toolName =
              entry?.toolUseResult?.type === 'create' ? 'Write' :
              entry?.message?.content?.[0]?.name ??
              entry?.tool_use?.name ??
              entry?.name;
            if (typeof toolName === 'string' && EDIT_TOOLS.has(toolName)) {
              return true;
            }
          } catch {
            // A single malformed line does not invalidate the whole transcript.
          }
        }
        return false;
      } catch (err) {
        // Unreadable transcript: err on the side of reminding.
        process.stderr.write(
          `[claudiao pr-reminder] transcript unreadable (${err?.message ?? 'unknown'}), defaulting to remind\n`,
        );
        return true;
      }
    }
  }
  return true;
}

if (!shouldRemind(payload)) {
  process.stdout.write(JSON.stringify({ continue: true }));
  process.exit(0);
}

const message = [
  '[claudiao] 🏁 Session ending with edits detected. Before opening a PR, consider:',
  '  • /pr-template — generates a structured PR description',
  '  • /security-checklist — pre-deploy OWASP checklist (if you touched endpoints/auth)',
  '  • /ui-review-checklist — if you touched visual components',
  '  • Conventional commits in English? Does the branch name follow the project pattern?',
].join('\n');

// Stop hooks do not accept hookSpecificOutput in the Claude Code schema (that
// field is exclusive to PreToolUse/UserPromptSubmit/PostToolUse). To remind
// the user without blocking, we use a top-level systemMessage.
process.stdout.write(
  JSON.stringify({
    continue: true,
    systemMessage: message,
  }),
);
