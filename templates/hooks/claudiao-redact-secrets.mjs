#!/usr/bin/env node
import { chmodSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOKEN_PATTERNS } from './lib/token-patterns.mjs';

export const REPLACEMENT = '[REDACTED]';
const MIN_LENGTH = 10;
const QUOTE = String.raw`(?:\\*["']|)`;
const VALUE = String.raw`([^\s"'\\@&;|]+)`;

export const SECRET_KINDS = [
  { kind: 'pgpassword', pattern: new RegExp(String.raw`PGPASSWORD=` + QUOTE + String.raw`([^\s"'\\]+)`, 'g') },
  { kind: 'env-secret', pattern: new RegExp(String.raw`(?:PASSWORD|PASSWD|SECRET_ACCESS_KEY|API_KEY|AUTH_TOKEN)\w{0,40}=` + QUOTE + VALUE, 'g') },
  { kind: 'password-param', pattern: new RegExp(String.raw`password=` + QUOTE + VALUE, 'g') },
  { kind: 'connection-url', pattern: /(?:postgres(?:ql)?|redshift|mysql|mongodb(?:\+srv)?|redis|amqps?):\/\/[^:/\s"'@]+:([^@\s"']+)@/g },
  ...TOKEN_PATTERNS.map(({ kind, pattern }) => ({ kind, pattern: new RegExp(String.raw`(` + pattern.source + String.raw`)`, 'g'), selfEvident: true })),
];

export const SECRET_PATTERNS = SECRET_KINDS.map(({ pattern }) => pattern);

const PLACEHOLDER = /^\$|\$\{|<[^>]*>|\*\*\*|your|fake|example|dummy|password|changeme|placeholder|redacted|xxxx|secret_here|test|process\.env|environ|getenv|env_var|vault|arn:|ssm/i;
const PREFILTER = new RegExp([/PASSWORD|PASSWD|SECRET_ACCESS_KEY|API_KEY|AUTH_TOKEN|password=|:\/\/[^/\s]{1,200}@/.source, ...TOKEN_PATTERNS.map(({ pattern }) => pattern.source)].join('|'));
const CHARACTER_CLASSES = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/];

export function looksLikeSecret(value) {
  if ([...value].length < MIN_LENGTH || PLACEHOLDER.test(value)) return false;
  return CHARACTER_CLASSES.filter((pattern) => pattern.test(value)).length >= 2;
}

function percentDecoded(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function trimTrailing(value) {
  return value.replace(/\\+$/, '').replace(/\)+$/, '');
}

export function classifySecrets(text) {
  const found = new Map();
  if (!PREFILTER.test(text)) return found;
  for (const { kind, pattern, selfEvident } of SECRET_KINDS) {
    for (const match of text.matchAll(pattern)) {
      const value = trimTrailing(match[1]);
      for (const candidate of new Set([value, percentDecoded(value)])) {
        if ((selfEvident || looksLikeSecret(candidate)) && !found.has(candidate)) found.set(candidate, kind);
      }
    }
  }
  return found;
}

export function collectSecrets(text) {
  return new Set(classifySecrets(text).keys());
}

function jsonEscaped(value) {
  return JSON.stringify(value).slice(1, -1);
}

function asciiOnly(escaped) {
  return escaped.replace(/[^\x00-\x7f]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

export function encodedVariants(secret) {
  const escaped = jsonEscaped(secret);
  const variants = new Set([secret, escaped, asciiOnly(escaped), jsonEscaped(escaped), jsonEscaped(asciiOnly(escaped))]);
  return [...variants].sort((left, right) => right.length - left.length);
}

export function buildMatcher(secrets) {
  const variants = new Set([...secrets].flatMap(encodedVariants));
  return [...variants].sort((left, right) => right.length - left.length);
}

export function redact(text, variants) {
  let count = 0;
  let result = text;
  for (const variant of variants) {
    const parts = result.split(variant);
    if (parts.length === 1) continue;
    count += parts.length - 1;
    result = parts.join(REPLACEMENT);
  }
  return { text: result, count };
}

export function readText(path) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path));
  } catch {
    return null;
  }
}

export function redactText(text) {
  const secrets = classifySecrets(text);
  const kinds = {};
  for (const kind of secrets.values()) kinds[kind] = (kinds[kind] ?? 0) + 1;
  const { text: redacted, count } = redact(text, buildMatcher(secrets.keys()));
  return { text: redacted, count, kinds };
}

export function atomicWrite(path, text) {
  const mode = statSync(path).mode & 0o777;
  const tempDir = mkdtempSync(join(dirname(path), '.redact-'));
  const tempPath = join(tempDir, 'file');
  try {
    writeFileSync(tempPath, text);
    chmodSync(tempPath, mode);
    renameSync(tempPath, path);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

export function redactFile(path) {
  const text = readText(path);
  if (text === null) return 0;
  const { text: redacted, count } = redactText(text);
  if (count > 0) atomicWrite(path, redacted);
  return count;
}

export function redactTranscript(payloadText) {
  let payload;
  try {
    payload = JSON.parse(payloadText);
  } catch {
    return { ok: true, count: 0 };
  }
  const transcript = payload?.transcript_path;
  if (typeof transcript !== 'string' || transcript.length === 0) return { ok: true, count: 0 };
  try {
    return { ok: true, count: redactFile(transcript) };
  } catch (error) {
    return { ok: false, count: 0, reason: error instanceof Error ? error.message : String(error) };
  }
}

function main() {
  let payloadText;
  try {
    payloadText = readFileSync(0, 'utf-8');
  } catch {
    return;
  }
  const outcome = redactTranscript(payloadText);
  if (!outcome.ok) process.stderr.write(`[security] redact-secrets failed: ${outcome.reason}\n`);
}

function invokedDirectly() {
  try {
    return fileURLToPath(import.meta.url) === realpathSync(process.argv[1]);
  } catch {
    return false;
  }
}

if (invokedDirectly()) main();
