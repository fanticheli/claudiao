#!/usr/bin/env node
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const SUMMARY_INSTRUCTIONS = 'Keep these verbatim in the summary: the path of the task contract file (or plan, or the file where the goal and done criteria were agreed), the questions still open, the latest change of direction the user asked for and the agreed next step. If no contract was written to a file, keep the agreed goal, the done criteria and what is out of scope.';

export const RECOVERY_CONTEXT = 'The context was just compacted. Before the next action, re-read the task contract file named in the summary and the state files the project CLAUDE.md points to. If the contract is not in a file, rebuild it from the summary, write it down and confirm it with the user before going on.';

export function decide(payload) {
  const event = payload?.hook_event_name;
  if (event === 'PreCompact') return { stdout: SUMMARY_INSTRUCTIONS };
  if (event === 'SessionStart' && payload.source === 'compact') {
    return {
      stdout: JSON.stringify({
        hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: RECOVERY_CONTEXT },
      }),
    };
  }
  return null;
}

function main() {
  let payload;
  try {
    payload = JSON.parse(readFileSync(0, 'utf-8'));
  } catch {
    return;
  }
  const output = decide(payload);
  if (output) process.stdout.write(output.stdout);
}

function invokedDirectly() {
  try {
    return fileURLToPath(import.meta.url) === realpathSync(process.argv[1]);
  } catch {
    return false;
  }
}

if (invokedDirectly()) main();
