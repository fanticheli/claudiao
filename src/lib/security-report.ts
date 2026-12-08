export type Severity = 'blocking' | 'high' | 'medium' | 'low' | 'info';

export type FindingStatus =
  | 'exploited'
  | 'failing'
  | 'partial'
  | 'held'
  | 'not_verified'
  | 'not_applicable';

export interface FindingLocation {
  file?: string;
  line?: number;
  endpoint?: string;
}

export interface Finding {
  id: string;
  domain: string;
  title: string;
  severity: Severity;
  status?: FindingStatus;
  location?: FindingLocation;
  evidence?: string;
  remediation?: string;
}

export interface SecurityReport {
  repo: string;
  mode: string;
  target?: string;
  generatedAt: string;
  findings: Finding[];
  scores?: { blueMaturity?: number; redExploitability?: number };
}

const SEVERITY_ORDER: Record<Severity, number> = { blocking: 0, high: 1, medium: 2, low: 3, info: 4 };
const SARIF_LEVEL: Record<Severity, 'error' | 'warning' | 'note'> = {
  blocking: 'error',
  high: 'error',
  medium: 'warning',
  low: 'note',
  info: 'note',
};
const SARIF_SECURITY_SEVERITY: Record<Severity, string> = {
  blocking: '9.5',
  high: '8.0',
  medium: '5.5',
  low: '3.0',
  info: '1.0',
};

export class InvalidSecurityReportError extends Error {}

export function parseSecurityReport(raw: string): SecurityReport {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new InvalidSecurityReportError('the findings file is not valid JSON');
  }
  if (typeof data !== 'object' || data === null) {
    throw new InvalidSecurityReportError('the findings file must be a JSON object');
  }
  const report = data as Partial<SecurityReport>;
  if (!Array.isArray(report.findings)) {
    throw new InvalidSecurityReportError('the findings file must have a "findings" array');
  }
  report.findings.forEach((finding, index) => {
    if (!finding || typeof finding.id !== 'string' || typeof finding.title !== 'string') {
      throw new InvalidSecurityReportError(`finding #${index + 1} needs at least an "id" and a "title"`);
    }
    if (!(finding.severity in SEVERITY_ORDER)) {
      throw new InvalidSecurityReportError(`finding "${finding.id}" has an unknown severity "${finding.severity}"`);
    }
  });
  return {
    repo: typeof report.repo === 'string' ? report.repo : 'unknown',
    mode: typeof report.mode === 'string' ? report.mode : 'audit',
    target: typeof report.target === 'string' ? report.target : undefined,
    generatedAt: typeof report.generatedAt === 'string' ? report.generatedAt : new Date().toISOString(),
    findings: report.findings as Finding[],
    scores: report.scores,
  };
}

function locationLabel(location?: FindingLocation): string {
  if (!location) return '—';
  if (location.file) return location.line ? `${location.file}:${location.line}` : location.file;
  if (location.endpoint) return location.endpoint;
  return '—';
}

export function toSarif(report: SecurityReport): object {
  const rules = new Map<string, object>();
  for (const finding of report.findings) {
    if (rules.has(finding.id)) continue;
    rules.set(finding.id, {
      id: finding.id,
      name: finding.title,
      shortDescription: { text: finding.title },
      ...(finding.remediation ? { help: { text: finding.remediation } } : {}),
      properties: {
        domain: finding.domain,
        'security-severity': SARIF_SECURITY_SEVERITY[finding.severity],
        tags: ['security', finding.domain].filter(Boolean),
      },
    });
  }

  const results = report.findings.map((finding) => {
    const locations = [];
    if (finding.location?.file) {
      locations.push({
        physicalLocation: {
          artifactLocation: { uri: finding.location.file },
          region: { startLine: finding.location.line ?? 1 },
        },
      });
    } else if (finding.location?.endpoint) {
      locations.push({ logicalLocations: [{ fullyQualifiedName: finding.location.endpoint, kind: 'route' }] });
    }
    return {
      ruleId: finding.id,
      level: SARIF_LEVEL[finding.severity],
      message: { text: finding.evidence ? `${finding.title} — ${finding.evidence}` : finding.title },
      ...(locations.length > 0 ? { locations } : {}),
      properties: {
        domain: finding.domain,
        severity: finding.severity,
        ...(finding.status ? { status: finding.status } : {}),
        ...(finding.remediation ? { remediation: finding.remediation } : {}),
      },
    };
  });

  return {
    $schema: 'https://raw.githubusercontent.com/oasis-tcs/sarif-spec/master/Schemata/sarif-schema-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'claudiao-security',
            informationUri: 'https://github.com/fanticheli/claudiao',
            rules: [...rules.values()],
          },
        },
        results,
        properties: {
          repo: report.repo,
          mode: report.mode,
          ...(report.target ? { target: report.target } : {}),
          generatedAt: report.generatedAt,
          ...(report.scores ? { scores: report.scores } : {}),
        },
      },
    ],
  };
}

export function toMarkdown(report: SecurityReport): string {
  const sorted = [...report.findings].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
  const lines: string[] = [];
  lines.push(`# Security report — ${report.repo}`);
  lines.push('');
  const meta = [`Mode: \`${report.mode}\``];
  if (report.target) meta.push(`Target: \`${report.target}\``);
  meta.push(`Generated: ${report.generatedAt}`);
  lines.push(meta.join(' · '));
  if (report.scores) {
    const score: string[] = [];
    if (report.scores.blueMaturity !== undefined) score.push(`Blue maturity: **${report.scores.blueMaturity}/10**`);
    if (report.scores.redExploitability !== undefined) score.push(`Red exploitability: **${report.scores.redExploitability}/10**`);
    if (score.length > 0) {
      lines.push('');
      lines.push(score.join(' · '));
    }
  }
  lines.push('');

  if (sorted.length === 0) {
    lines.push('No findings.');
    lines.push('');
    return lines.join('\n');
  }

  lines.push('| # | Domain | Finding | Severity | Status | Location |');
  lines.push('|---|---|---|---|---|---|');
  sorted.forEach((finding, index) => {
    lines.push(
      `| ${index + 1} | ${finding.domain} | ${finding.title} | ${finding.severity} | ${finding.status ?? '—'} | \`${locationLabel(finding.location)}\` |`,
    );
  });
  lines.push('');

  const actionable = sorted.filter((finding) => finding.severity === 'blocking' || finding.severity === 'high');
  if (actionable.length > 0) {
    lines.push('## Priority findings');
    lines.push('');
    for (const finding of actionable) {
      lines.push(`### ${finding.title} (${finding.severity}, ${finding.domain})`);
      lines.push(`- Location: \`${locationLabel(finding.location)}\``);
      if (finding.evidence) lines.push(`- Evidence: ${finding.evidence}`);
      if (finding.remediation) lines.push(`- Fix: ${finding.remediation}`);
      lines.push('');
    }
  }

  return lines.join('\n');
}

export function reportTimestamp(now: Date): string {
  return now.toISOString().replace(/:/g, '-').replace(/\..+$/, '');
}

export interface RenderedReport {
  sarifName: string;
  sarifContent: string;
  markdownName: string;
  markdownContent: string;
}

export function renderReport(report: SecurityReport, now: Date): RenderedReport {
  const stamp = reportTimestamp(now);
  const base = `report-${report.mode}-${stamp}`;
  return {
    sarifName: `${base}.sarif.json`,
    sarifContent: `${JSON.stringify(toSarif(report), null, 2)}\n`,
    markdownName: `${base}.md`,
    markdownContent: toMarkdown(report),
  };
}
