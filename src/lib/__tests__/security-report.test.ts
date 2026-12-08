import { describe, it, expect } from 'vitest';
import {
  InvalidSecurityReportError,
  parseSecurityReport,
  renderReport,
  toMarkdown,
  toSarif,
  type SecurityReport,
} from '../security-report.js';

const report: SecurityReport = {
  repo: 'demo',
  mode: 'spar',
  target: '127.0.0.1:3000',
  generatedAt: '2026-12-08T18:00:00.000Z',
  scores: { blueMaturity: 4, redExploitability: 2 },
  findings: [
    { id: 'idor', domain: 'access', title: 'IDOR', severity: 'high', status: 'exploited', location: { endpoint: 'GET /orders/2' }, evidence: 'leaked', remediation: 'filter by owner' },
    { id: 'sqli', domain: 'input', title: 'SQLi', severity: 'blocking', status: 'exploited', location: { file: 'src/search.ts', line: 9 } },
    { id: 'secret', domain: 'platform', title: 'Secret', severity: 'medium', location: { file: 'src/config.ts', line: 3 } },
  ],
};

describe('parseSecurityReport', () => {
  it('rejects non-JSON', () => {
    expect(() => parseSecurityReport('not json')).toThrow(InvalidSecurityReportError);
  });

  it('rejects a payload without a findings array', () => {
    expect(() => parseSecurityReport('{"repo":"x"}')).toThrow(/findings/);
  });

  it('rejects a finding without id or title', () => {
    expect(() => parseSecurityReport('{"findings":[{"id":"x"}]}')).toThrow(/id.*title|title/);
  });

  it('rejects an unknown severity', () => {
    expect(() => parseSecurityReport('{"findings":[{"id":"x","title":"t","severity":"huge"}]}')).toThrow(/severity/);
  });

  it('fills defaults for missing optional fields', () => {
    const parsed = parseSecurityReport('{"findings":[{"id":"x","title":"t","severity":"low"}]}');
    expect(parsed.repo).toBe('unknown');
    expect(parsed.mode).toBe('audit');
    expect(parsed.generatedAt).toMatch(/\d{4}-\d{2}-\d{2}T/);
  });
});

describe('toSarif', () => {
  const sarif = toSarif(report) as any;

  it('is SARIF 2.1.0 with one run', () => {
    expect(sarif.version).toBe('2.1.0');
    expect(sarif.runs).toHaveLength(1);
    expect(sarif.runs[0].tool.driver.name).toBe('claudiao-security');
  });

  it('creates one rule per unique finding id and one result per finding', () => {
    expect(sarif.runs[0].tool.driver.rules).toHaveLength(3);
    expect(sarif.runs[0].results).toHaveLength(3);
  });

  it('maps severity to the SARIF level', () => {
    const level = Object.fromEntries(sarif.runs[0].results.map((r: any) => [r.ruleId, r.level]));
    expect(level.sqli).toBe('error');
    expect(level.idor).toBe('error');
    expect(level.secret).toBe('warning');
  });

  it('uses a physical location for a file and a logical one for an endpoint', () => {
    const byId = Object.fromEntries(sarif.runs[0].results.map((r: any) => [r.ruleId, r]));
    expect(byId.sqli.locations[0].physicalLocation.artifactLocation.uri).toBe('src/search.ts');
    expect(byId.sqli.locations[0].physicalLocation.region.startLine).toBe(9);
    expect(byId.idor.locations[0].logicalLocations[0].fullyQualifiedName).toBe('GET /orders/2');
  });

  it('carries mode, target and scores in the run properties', () => {
    expect(sarif.runs[0].properties.mode).toBe('spar');
    expect(sarif.runs[0].properties.target).toBe('127.0.0.1:3000');
    expect(sarif.runs[0].properties.scores).toEqual({ blueMaturity: 4, redExploitability: 2 });
  });

  it('handles an empty findings list', () => {
    const empty = toSarif({ ...report, findings: [] }) as any;
    expect(empty.runs[0].results).toEqual([]);
    expect(empty.runs[0].tool.driver.rules).toEqual([]);
  });
});

describe('toMarkdown', () => {
  const md = toMarkdown(report);

  it('orders findings by severity, worst first', () => {
    expect(md.indexOf('SQLi')).toBeLessThan(md.indexOf('IDOR'));
    expect(md.indexOf('IDOR')).toBeLessThan(md.indexOf('Secret'));
  });

  it('shows the scores and only lists high and blocking in the priority section', () => {
    expect(md).toContain('Blue maturity: **4/10**');
    expect(md).toContain('## Priority findings');
    expect(md).toContain('### SQLi');
    expect(md).not.toContain('### Secret');
  });

  it('says so when there are no findings', () => {
    expect(toMarkdown({ ...report, findings: [] })).toContain('No findings.');
  });
});

describe('renderReport', () => {
  it('names both files from the mode and a colon-free timestamp', () => {
    const rendered = renderReport(report, new Date('2026-12-08T19:43:41.000Z'));
    expect(rendered.sarifName).toBe('report-spar-2026-12-08T19-43-41.sarif.json');
    expect(rendered.markdownName).toBe('report-spar-2026-12-08T19-43-41.md');
    expect(() => JSON.parse(rendered.sarifContent)).not.toThrow();
  });
});
