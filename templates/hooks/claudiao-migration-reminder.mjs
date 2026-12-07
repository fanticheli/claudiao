#!/usr/bin/env node
// claudiao-managed hook — migration reminder
// Triggers: reminds /sql-templates when creating migrations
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

const pattern = /(migrations?\/|\.sql$|alembic\/versions|prisma\/migrations|db\/migrate)/i;
if (!pattern.test(filePath)) process.exit(0);

const message = `[claudiao] Migration detected (${filePath}). Quick checklist: CREATE INDEX CONCURRENTLY? ALTER ... NOT NULL via CHECK NOT VALID + VALIDATE on large tables? Backfill in batches with SKIP LOCKED? See /sql-templates for zero-downtime patterns.`;

process.stdout.write(
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      additionalContext: message,
    },
  }),
);
