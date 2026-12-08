import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  blockedByEnvironment,
  buildPayload,
  disableTelemetry,
  enableTelemetry,
  readTelemetryState,
  reportCommand,
  sendTelemetry,
  telemetryEndpoint,
  TELEMETRY_ENDPOINT,
  writeTelemetryState,
} from '../telemetry.js';

const ALLOWED_FIELDS = ['command', 'day', 'installId', 'modules', 'node', 'platform', 'status', 'version'];
const ENDPOINT_ENV = { CLAUDIAO_TELEMETRY_URL: 'https://telemetry.example.test/v1/events' };

let dir: string;
let file: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'claudiao-telemetry-'));
  file = join(dir, 'telemetry.json');
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function okPost() {
  return vi.fn(async (_url: string, _body: string, _timeoutMs: number) => 204);
}

describe('buildPayload', () => {
  it('contains only the allowed fields', () => {
    const payload = buildPayload({
      installId: 'id',
      command: 'hooks install',
      status: 'ok',
      modules: ['core'],
      version: '2.2.1',
      nodeVersion: '22.4.1',
      platform: 'linux',
      now: new Date('2026-12-08T23:59:00Z'),
    });
    expect(Object.keys(payload).sort()).toEqual(ALLOWED_FIELDS);
    expect(payload).toMatchObject({ node: 22, day: '2026-12-08', command: 'hooks install' });
  });
});

describe('telemetry state', () => {
  it('has no decision until the user answers', () => {
    expect(readTelemetryState(file)).toBeNull();
  });

  it('keeps the install id across enables and deletes it on off', () => {
    const first = enableTelemetry(file);
    expect(first.installId).toMatch(/^[0-9a-f-]{36}$/);
    expect(enableTelemetry(file).installId).toBe(first.installId);
    disableTelemetry(file);
    expect(JSON.parse(readFileSync(file, 'utf-8'))).toEqual({ enabled: false });
  });
});

describe('blockedByEnvironment', () => {
  it.each([
    [{ DO_NOT_TRACK: '1' }, 'DO_NOT_TRACK'],
    [{ CLAUDIAO_TELEMETRY: '0' }, 'CLAUDIAO_TELEMETRY'],
    [{ CI: 'true' }, 'CI'],
    [{ DO_NOT_TRACK: '0' }, null],
    [{}, null],
  ])('%o → %s', (env, expected) => {
    expect(blockedByEnvironment(env)).toBe(expected);
  });
});

describe('telemetryEndpoint', () => {
  it('uses the public endpoint unless CLAUDIAO_TELEMETRY_URL overrides it', () => {
    expect(telemetryEndpoint({})).toBe(TELEMETRY_ENDPOINT);
    expect(telemetryEndpoint(ENDPOINT_ENV)).toBe(ENDPOINT_ENV.CLAUDIAO_TELEMETRY_URL);
  });
});

describe('reportCommand', () => {
  it('sends when the user opted in', async () => {
    enableTelemetry(file);
    const post = okPost();
    await reportCommand('doctor', 'ok', { file, env: ENDPOINT_ENV, post, modules: ['core'] });
    expect(post).toHaveBeenCalledOnce();
    const body = JSON.parse(String(post.mock.calls[0]?.[1]));
    expect(Object.keys(body).sort()).toEqual(ALLOWED_FIELDS);
  });

  it.each([
    ['no decision', () => undefined, ENDPOINT_ENV],
    ['off', () => disableTelemetry(file), ENDPOINT_ENV],
    ['DO_NOT_TRACK', () => enableTelemetry(file), { ...ENDPOINT_ENV, DO_NOT_TRACK: '1' }],
    ['CI', () => enableTelemetry(file), { ...ENDPOINT_ENV, CI: 'true' }],
    ['CLAUDIAO_TELEMETRY=0', () => enableTelemetry(file), { ...ENDPOINT_ENV, CLAUDIAO_TELEMETRY: '0' }],
  ])('sends nothing when %s', async (_label, arrange, env) => {
    arrange();
    const post = okPost();
    await reportCommand('doctor', 'ok', { file, env, post, modules: [] });
    expect(post).not.toHaveBeenCalled();
  });

  it('never reports the telemetry commands themselves', async () => {
    enableTelemetry(file);
    const post = okPost();
    await reportCommand('telemetry off', 'ok', { file, env: ENDPOINT_ENV, post, modules: [] });
    expect(post).not.toHaveBeenCalled();
  });

  it('ignores a corrupt state file', async () => {
    writeTelemetryState({ enabled: true }, file);
    const post = okPost();
    await reportCommand('doctor', 'ok', { file, env: ENDPOINT_ENV, post, modules: [] });
    expect(post).not.toHaveBeenCalled();
  });
});

describe('sendTelemetry', () => {
  const payload = buildPayload({ installId: 'id', command: 'doctor', status: 'ok', modules: [], version: '1.0.0' });

  it('swallows a network failure without touching the exit code', async () => {
    const before = process.exitCode;
    const post = vi.fn(async () => {
      throw new Error('offline');
    });
    await expect(sendTelemetry(payload, 'https://x.test', post)).resolves.toBe(false);
    expect(process.exitCode).toBe(before);
  });

  it('gives up after the timeout and frees the process', async () => {
    const server = createServer(() => undefined);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    const started = Date.now();
    await expect(sendTelemetry(payload, `http://127.0.0.1:${port}/v1/events`, undefined, 50)).resolves.toBe(false);
    expect(Date.now() - started).toBeLessThan(1000);
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  });
});
