#!/usr/bin/env node
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const INJECTED_PROMPT = /^\s*<(task-notification|system-reminder|local-command|bash-input|bash-stdout|bash-stderr|command-name|command-message)/;

export const BREVITY_REMINDER = '[brevity] Open with the conclusion in 1-2 sentences, in plain language. Only one question per answer, no a/b/c option menus: recommend a path. No ID, acronym or internal name (card, PR, lease, gate) without saying what it is. Only the detail that is needed.';

export function decide(payload) {
  if (payload?.hook_event_name !== 'UserPromptSubmit') return null;
  const prompt = String(payload.prompt ?? '');
  if (prompt.trim() === '' || INJECTED_PROMPT.test(prompt)) return null;
  return {
    hookSpecificOutput: {
      hookEventName: 'UserPromptSubmit',
      additionalContext: BREVITY_REMINDER,
    },
  };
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
