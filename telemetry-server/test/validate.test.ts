import { describe, it, expect } from 'vitest';
import { validateEvent } from '../src/validate.js';

const NOW = new Date('2026-12-08T12:00:00Z');

function event(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    installId: '3f2b8c1e-9a4d-4e7f-8b2a-1c5d6e7f8a9b',
    version: '2.3.0',
    command: 'hooks install',
    status: 'ok',
    modules: ['security', 'core'],
    node: 22,
    platform: 'linux',
    day: '2026-12-08',
    ...overrides,
  };
}

describe('validateEvent', () => {
  it('accepts the payload the CLI sends and normalizes modules', () => {
    expect(validateEvent(event(), NOW)).toMatchObject({ command: 'hooks install', modules: ['core', 'security'] });
  });

  it('rejects any extra field, so nothing beyond the documented payload is stored', () => {
    expect(validateEvent(event({ hostname: 'laptop' }), NOW)).toBeNull();
  });

  it('rejects a missing field', () => {
    const { platform: _platform, ...rest } = event();
    expect(validateEvent(rest, NOW)).toBeNull();
  });

  it.each([
    ['installId', 'igor@example.com'],
    ['version', '2.3.0; DROP TABLE events'],
    ['command', 'redact --project /home/someone/secret'],
    ['status', 'crashed'],
    ['modules', ['/home/someone']],
    ['modules', Array.from({ length: 21 }, (_, index) => `m${index}x`)],
    ['node', 22.5],
    ['platform', 'my-hostname'],
    ['day', '2026-12-08T10:00:00Z'],
    ['day', '2026-12-01'],
  ])('rejects a bad %s', (field, value) => {
    expect(validateEvent(event({ [field]: value }), NOW)).toBeNull();
  });

  it('accepts a day off by one because of time zones', () => {
    expect(validateEvent(event({ day: '2026-12-07' }), NOW)).not.toBeNull();
    expect(validateEvent(event({ day: '2026-12-09' }), NOW)).not.toBeNull();
  });

  it('rejects non-objects', () => {
    expect(validateEvent(null, NOW)).toBeNull();
    expect(validateEvent([], NOW)).toBeNull();
    expect(validateEvent('x', NOW)).toBeNull();
  });
});
