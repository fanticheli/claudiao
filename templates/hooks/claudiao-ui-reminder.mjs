#!/usr/bin/env node
// claudiao-managed hook — UI review reminder
// Triggers: reminds /ui-review-checklist when editing frontend components
// Cross-platform (Node.js). Does NOT block. Only reminds.

import { readFileSync } from 'node:fs';

let payload;
try {
  payload = JSON.parse(readFileSync(0, 'utf-8'));
} catch {
  process.exit(0);
}

const filePath = payload?.tool_input?.file_path;
if (typeof filePath !== 'string' || filePath.length === 0) process.exit(0);

const pattern = /\.(tsx|jsx|vue|svelte)$|\/components?\/|\/pages?\/|\/views?\//i;
if (!pattern.test(filePath)) process.exit(0);

const message = `[claudiao] UI component being edited (${filePath}). Before opening a PR, consider /ui-review-checklist: visual hierarchy, accessibility (labels, focus, contrast), responsiveness (320px+), states (loading/empty/error), 44px touch targets.`;

process.stdout.write(
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      additionalContext: message,
    },
  }),
);
