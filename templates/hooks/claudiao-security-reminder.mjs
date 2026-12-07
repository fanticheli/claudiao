#!/usr/bin/env node
// claudiao-managed hook — security reminder
// Triggers: reminds /security-checklist when editing endpoints/auth/routes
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

const pattern = /(controller|route|handler|endpoint|middleware|guard|\/api\/|\/auth\/|webhook)/i;
if (!pattern.test(filePath)) process.exit(0);

const message = `[claudiao] File looks like an endpoint/auth (${filePath}). Before calling it done, consider running /security-checklist to validate: input validation, auth guard, rate limit, secrets, CORS. This is a reminder, not a block.`;

process.stdout.write(
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      additionalContext: message,
    },
  }),
);
