#!/usr/bin/env node
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const REDACTOR_SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'claudiao-redact-secrets.py');

export function redactTranscript(payloadText) {
  const result = spawnSync('python3', [REDACTOR_SCRIPT, '--hook'], {
    input: payloadText,
    encoding: 'utf-8',
    timeout: 55_000,
  });
  if (result.error) return { ok: false, reason: result.error.message };
  return { ok: result.status === 0, reason: result.stderr ?? '' };
}

function main() {
  let payloadText;
  try {
    payloadText = readFileSync(0, 'utf-8');
  } catch {
    return;
  }
  const outcome = redactTranscript(payloadText);
  if (!outcome.ok) process.stderr.write(`[security] redact-secrets falhou: ${outcome.reason}\n`);
}

function invokedDirectly() {
  try {
    return fileURLToPath(import.meta.url) === realpathSync(process.argv[1]);
  } catch {
    return false;
  }
}

if (invokedDirectly()) main();
