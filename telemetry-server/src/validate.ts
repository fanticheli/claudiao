export interface TelemetryEvent {
  installId: string;
  version: string;
  command: string;
  status: 'ok' | 'error';
  modules: string[];
  node: number;
  platform: string;
  day: string;
}

const EXPECTED_FIELDS = ['command', 'day', 'installId', 'modules', 'node', 'platform', 'status', 'version'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const SEMVER = /^\d{1,3}\.\d{1,3}\.\d{1,3}(?:-[0-9a-z.]{1,20})?$/;
const COMMAND = /^[a-z]{2,20}(?: [a-z-]{2,20})?$/;
const MODULE = /^[a-z][a-z0-9-]{1,30}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const PLATFORMS = new Set(['aix', 'android', 'darwin', 'freebsd', 'linux', 'openbsd', 'sunos', 'win32']);
const MAX_MODULES = 20;
const DAY_MS = 86_400_000;

function isAcceptedDay(day: string, now: Date): boolean {
  if (!DAY.test(day)) return false;
  const parsed = Date.parse(`${day}T00:00:00Z`);
  if (Number.isNaN(parsed)) return false;
  const today = Date.parse(`${now.toISOString().slice(0, 10)}T00:00:00Z`);
  return Math.abs(parsed - today) <= DAY_MS;
}

export function validateEvent(input: unknown, now: Date = new Date()): TelemetryEvent | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const record = input as Record<string, unknown>;
  if (Object.keys(record).sort().join(',') !== EXPECTED_FIELDS.join(',')) return null;

  const { installId, version, command, status, modules, node, platform, day } = record;
  if (typeof installId !== 'string' || !UUID.test(installId)) return null;
  if (typeof version !== 'string' || !SEMVER.test(version)) return null;
  if (typeof command !== 'string' || !COMMAND.test(command)) return null;
  if (status !== 'ok' && status !== 'error') return null;
  if (!Array.isArray(modules) || modules.length > MAX_MODULES) return null;
  if (!modules.every((module) => typeof module === 'string' && MODULE.test(module))) return null;
  if (typeof node !== 'number' || !Number.isInteger(node) || node < 14 || node > 99) return null;
  if (typeof platform !== 'string' || !PLATFORMS.has(platform)) return null;
  if (typeof day !== 'string' || !isAcceptedDay(day, now)) return null;

  return {
    installId,
    version,
    command,
    status,
    modules: [...new Set(modules as string[])].sort(),
    node,
    platform,
    day,
  };
}
