import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { securityExport } from '../security-export.js';

describe('securityExport', () => {
  let sandbox: string;
  let findingsPath: string;
  let outDir: string;

  beforeEach(() => {
    sandbox = mkdtempSync(join(tmpdir(), 'claudiao-sec-export-'));
    findingsPath = join(sandbox, 'findings.json');
    outDir = join(sandbox, 'out');
    writeFileSync(
      findingsPath,
      JSON.stringify({
        repo: 'demo',
        mode: 'attack',
        target: '127.0.0.1:3000',
        findings: [{ id: 'sqli', domain: 'input', title: 'SQLi', severity: 'blocking', location: { file: 'a.ts', line: 1 } }],
      }),
    );
  });

  afterEach(() => {
    rmSync(sandbox, { recursive: true, force: true });
    process.exitCode = 0;
  });

  it('writes a SARIF and a markdown report to the chosen directory', () => {
    securityExport({ in: findingsPath, out: outDir }, new Date('2026-12-08T19:43:41.000Z'));
    const files = readdirSync(outDir);
    const sarif = files.find((f) => f.endsWith('.sarif.json'));
    const markdown = files.find((f) => f.endsWith('.md'));
    expect(sarif).toBeDefined();
    expect(markdown).toBeDefined();
    const parsed = JSON.parse(readFileSync(join(outDir, sarif as string), 'utf-8'));
    expect(parsed.version).toBe('2.1.0');
    expect(parsed.runs[0].results).toHaveLength(1);
  });

  it('creates the output directory when it does not exist', () => {
    const nested = join(outDir, 'deep', 'path');
    securityExport({ in: findingsPath, out: nested });
    expect(readdirSync(nested).length).toBe(2);
  });

  it('fails without --in', () => {
    securityExport({});
    expect(process.exitCode).toBe(1);
  });

  it('fails on a missing findings file', () => {
    securityExport({ in: join(sandbox, 'nope.json'), out: outDir });
    expect(process.exitCode).toBe(1);
  });

  it('fails on an invalid findings file', () => {
    const bad = join(sandbox, 'bad.json');
    writeFileSync(bad, '{"findings":[{"id":"x"}]}');
    securityExport({ in: bad, out: outDir });
    expect(process.exitCode).toBe(1);
  });
});
