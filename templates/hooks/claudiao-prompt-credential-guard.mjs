#!/usr/bin/env node
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const CREDENTIAL_URL = /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|rediss?|amqps?):\/\/[^\s:/@"'<>]+:([^\s@/"']+)@/gi;
const PLACEHOLDER_PASSWORD = /^(\$\{?[A-Za-z_]|<[^>]*>$|\*+$|\[REDACTED\]$)/i;
export const BLOCK_MESSAGE = 'Credential detected in the prompt. Use claudiao-db (or another way to load the credential into the environment) instead of pasting the password.\n';

export function hasCredentialUrl(prompt) {
  for (const match of String(prompt).matchAll(CREDENTIAL_URL)) {
    if (!PLACEHOLDER_PASSWORD.test(match[1])) return true;
  }
  return false;
}

function readPrompt() {
  try {
    const payload = JSON.parse(readFileSync(0, 'utf8'));
    return typeof payload?.prompt === 'string' ? payload.prompt : '';
  } catch {
    return '';
  }
}

function main() {
  if (hasCredentialUrl(readPrompt())) {
    process.stderr.write(BLOCK_MESSAGE);
    process.exit(2);
  }
}

function invokedDirectly() {
  try {
    return fileURLToPath(import.meta.url) === realpathSync(process.argv[1]);
  } catch {
    return false;
  }
}

if (invokedDirectly()) main();
