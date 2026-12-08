import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { dirname } from 'node:path';
import { TELEMETRY_FILE } from './paths.js';
import { debug } from './format.js';
import { getPackageVersion } from './package-info.js';
import { readConfig } from './disabled.js';
import { resolveActiveModules } from './modules.js';

export const TELEMETRY_ENDPOINT = 'https://claudiao-telemetry.fanticheli.workers.dev/v1/events';
export const TELEMETRY_TIMEOUT_MS = 1000;

export interface TelemetryState {
  enabled: boolean;
  installId?: string;
}

export type CommandStatus = 'ok' | 'error';

export interface TelemetryPayload {
  installId: string;
  version: string;
  command: string;
  status: CommandStatus;
  modules: string[];
  node: number;
  platform: string;
  day: string;
}

type Environment = Record<string, string | undefined>;
export type PostJson = (url: string, body: string, timeoutMs: number) => Promise<number>;

export const postJson: PostJson = (url, body, timeoutMs) =>
  new Promise((resolve, reject) => {
    const target = new URL(url);
    const send = target.protocol === 'https:' ? httpsRequest : httpRequest;
    const req = send(target, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
    });
    const timer = setTimeout(() => req.destroy(new Error(`timed out after ${timeoutMs} ms`)), timeoutMs);
    req.on('response', (res) => {
      res.resume();
      clearTimeout(timer);
      resolve(res.statusCode ?? 0);
    });
    req.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    req.end(body);
  });

function isTruthyFlag(value: string | undefined): boolean {
  if (value === undefined) return false;
  const normalized = value.trim().toLowerCase();
  return normalized !== '' && normalized !== '0' && normalized !== 'false';
}

export function readTelemetryState(file: string = TELEMETRY_FILE): TelemetryState | null {
  if (!existsSync(file)) return null;
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf-8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const { enabled, installId } = parsed as Record<string, unknown>;
    if (typeof enabled !== 'boolean') return null;
    return typeof installId === 'string' && installId.length > 0 ? { enabled, installId } : { enabled };
  } catch (err) {
    debug(`readTelemetryState: ignored unreadable ${file} (${err instanceof Error ? err.message : String(err)})`);
    return null;
  }
}

export function writeTelemetryState(state: TelemetryState, file: string = TELEMETRY_FILE): void {
  mkdirSync(dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  writeFileSync(temporary, JSON.stringify(state, null, 2) + '\n');
  renameSync(temporary, file);
}

export function enableTelemetry(file: string = TELEMETRY_FILE): TelemetryState {
  const current = readTelemetryState(file);
  const state: TelemetryState = { enabled: true, installId: current?.installId ?? randomUUID() };
  writeTelemetryState(state, file);
  return state;
}

export function disableTelemetry(file: string = TELEMETRY_FILE): TelemetryState {
  const state: TelemetryState = { enabled: false };
  writeTelemetryState(state, file);
  return state;
}

export function blockedByEnvironment(env: Environment = process.env): string | null {
  if (isTruthyFlag(env.DO_NOT_TRACK)) return 'DO_NOT_TRACK';
  if (env.CLAUDIAO_TELEMETRY !== undefined && !isTruthyFlag(env.CLAUDIAO_TELEMETRY)) return 'CLAUDIAO_TELEMETRY';
  if (isTruthyFlag(env.CI)) return 'CI';
  return null;
}

export function telemetryEndpoint(env: Environment = process.env): string | null {
  const endpoint = env.CLAUDIAO_TELEMETRY_URL || TELEMETRY_ENDPOINT;
  return endpoint.length > 0 ? endpoint : null;
}

export function buildPayload(input: {
  installId: string;
  command: string;
  status: CommandStatus;
  modules: string[];
  version?: string;
  nodeVersion?: string;
  platform?: string;
  now?: Date;
}): TelemetryPayload {
  const nodeVersion = input.nodeVersion ?? process.versions.node;
  return {
    installId: input.installId,
    version: input.version ?? getPackageVersion(),
    command: input.command,
    status: input.status,
    modules: [...input.modules],
    node: Number.parseInt(nodeVersion.split('.')[0] ?? '0', 10),
    platform: input.platform ?? process.platform,
    day: (input.now ?? new Date()).toISOString().slice(0, 10),
  };
}

export async function sendTelemetry(
  payload: TelemetryPayload,
  endpoint: string,
  post: PostJson = postJson,
  timeoutMs: number = TELEMETRY_TIMEOUT_MS,
): Promise<boolean> {
  try {
    const status = await post(endpoint, JSON.stringify(payload), timeoutMs);
    const ok = status >= 200 && status < 300;
    if (!ok) debug(`telemetry: endpoint answered ${status}`);
    return ok;
  } catch (err) {
    debug(`telemetry: send failed (${err instanceof Error ? err.message : String(err)})`);
    return false;
  }
}

export function isTelemetryCommand(command: string): boolean {
  return command === 'telemetry' || command.startsWith('telemetry ');
}

export async function reportCommand(
  command: string,
  status: CommandStatus,
  deps: { file?: string; env?: Environment; post?: PostJson; modules?: string[]; now?: Date } = {},
): Promise<void> {
  if (isTelemetryCommand(command)) return;
  const env = deps.env ?? process.env;
  if (blockedByEnvironment(env)) return;
  const state = readTelemetryState(deps.file);
  if (!state?.enabled || !state.installId) return;
  const endpoint = telemetryEndpoint(env);
  if (!endpoint) {
    debug('telemetry: no endpoint configured, nothing sent');
    return;
  }
  const payload = buildPayload({
    installId: state.installId,
    command,
    status,
    modules: deps.modules ?? resolveActiveModules(readConfig().modules),
    now: deps.now,
  });
  await sendTelemetry(payload, endpoint, deps.post);
}
