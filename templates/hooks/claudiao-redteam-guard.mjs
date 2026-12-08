#!/usr/bin/env node
import { readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OFFENSIVE_TOOLS = /\b(sqlmap|nikto|nmap|masscan|ffuf|wfuzz|gobuster|feroxbuster|dirb|dirsearch|nuclei|hydra|medusa|patator|msfconsole|msfvenom|metasploit|wpscan|sslscan|testssl|arachni|commix|xsser|zaproxy|whatweb|dalfox)\b/i;
const ATTACK_MARKER = /(\bunion\s+select\b|'\s*or\s*'?1'?\s*=\s*'?1|;\s*--|\.\.\/\.\.\/|%2e%2e%2f|<script\b|\bonerror\s*=|\$\{jndi:|\.\.%2f|\/etc\/passwd)/i;
const PROBING_CLIENT = /\b(curl|wget|http|httpie|nc|ncat|netcat)\b/i;
const DESTRUCTIVE = /\b(hping3|slowloris|slowhttptest|t50|goldeneye)\b|--flood|--dos\b|:\(\)\s*\{/i;
const LOOPBACK = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1', '[::1]']);
const FILE_ARGUMENT = /\.(txt|json|csv|lst|list|xml|ya?ml|html?|conf|cfg|ini|log|md|js|mjs|ts|py|sh|env|bak|out|tmp|dict|db)$/i;

export const PANEL = '[security] red team guard';

function configuredTargets() {
  try {
    const raw = readFileSync(join(homedir(), '.claudiao', 'local.json'), 'utf8');
    const targets = JSON.parse(raw)?.redteam?.targets;
    if (!Array.isArray(targets)) return new Set();
    return new Set(targets.map((entry) => hostOf(String(entry))).filter(Boolean));
  } catch {
    return new Set();
  }
}

function hostOf(value) {
  let host = String(value).trim().replace(/^[a-z]+:\/\//i, '');
  host = host.split('/')[0].split('@').pop();
  host = host.replace(/:\d+$/, '');
  return host.toLowerCase();
}

export function isOffensive(command) {
  const text = String(command ?? '');
  if (OFFENSIVE_TOOLS.test(text)) return true;
  if (DESTRUCTIVE.test(text)) return true;
  if (PROBING_CLIENT.test(text) && ATTACK_MARKER.test(text)) return true;
  return false;
}

export function extractHosts(command) {
  const text = String(command ?? '');
  const hosts = new Set();
  for (const match of text.matchAll(/\bhttps?:\/\/([^/\s:'"`]+)(?::\d+)?/gi)) hosts.add(match[1].toLowerCase());
  for (const match of text.matchAll(/(?:^|\s)((?:\d{1,3}\.){3}\d{1,3}|localhost|[a-z0-9-]+(?:\.[a-z0-9-]+)+)(?::\d+)?(?=\s|$|\/)/gi)) {
    if (FILE_ARGUMENT.test(match[1])) continue;
    hosts.add(hostOf(match[1]));
  }
  return [...hosts].filter(Boolean);
}

export function hasMassTarget(command) {
  return /\b(?:\d{1,3}\.){3}\d{1,3}\/\d{1,2}\b/.test(String(command ?? '')) || /\s-iL\s/.test(String(command ?? ''));
}

export function decide(payload, { allowlist = configuredTargets() } = {}) {
  if (payload?.hook_event_name !== 'PreToolUse' || payload.tool_name !== 'Bash') return null;
  const command = payload.tool_input?.command ?? '';
  if (!isOffensive(command)) return null;

  const deny = (reason) => ({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'deny',
      permissionDecisionReason: `${PANEL} BLOCKED: ${reason}`,
    },
  });

  if (DESTRUCTIVE.test(command)) {
    return deny('denial-of-service or flooding tooling is never allowed, even against the lab. The goal is to find exploitable flaws, not to take a target down.');
  }
  if (hasMassTarget(command)) {
    return deny('mass targeting (a CIDR range or a host list) is not allowed. Attack one declared lab target at a time.');
  }

  const allowed = new Set([...LOOPBACK, ...allowlist]);
  const hosts = extractHosts(command);
  if (hosts.length === 0) {
    return deny('an offensive command without a clear target. Point the attack at an allowlisted lab host (loopback, or a host under redteam.targets in ~/.claudiao/local.json).');
  }
  const outside = hosts.filter((host) => !allowed.has(host));
  if (outside.length > 0) {
    return deny(`target "${outside.join(', ')}" is not on the red team allowlist. Only loopback and hosts under redteam.targets in ~/.claudiao/local.json may be attacked. Attacking anything else is out of scope and likely illegal.`);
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
