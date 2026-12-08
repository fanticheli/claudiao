import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLAUDIAO_HOME } from '../lib/paths.js';
import { error, info, success } from '../lib/format.js';
import { InvalidSecurityReportError, parseSecurityReport, renderReport } from '../lib/security-report.js';

export interface SecurityExportOptions {
  in?: string;
  out?: string;
}

export function securityReportDir(repo: string): string {
  return join(CLAUDIAO_HOME, 'security', repo);
}

export function securityExport(options: SecurityExportOptions, now: Date = new Date()): void {
  if (!options.in) {
    error('Missing --in <findings.json>: the structured findings file to export.');
    process.exitCode = 1;
    return;
  }

  let raw: string;
  try {
    raw = readFileSync(options.in, 'utf-8');
  } catch {
    error(`Cannot read the findings file: ${options.in}`);
    process.exitCode = 1;
    return;
  }

  let report;
  try {
    report = parseSecurityReport(raw);
  } catch (err) {
    if (err instanceof InvalidSecurityReportError) {
      error(`Invalid findings file: ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }

  const outDir = options.out ?? securityReportDir(report.repo);
  const rendered = renderReport(report, now);
  mkdirSync(outDir, { recursive: true });
  const sarifPath = join(outDir, rendered.sarifName);
  const markdownPath = join(outDir, rendered.markdownName);
  writeFileSync(sarifPath, rendered.sarifContent);
  writeFileSync(markdownPath, rendered.markdownContent);

  success(`Exported ${report.findings.length} finding(s) from mode "${report.mode}".`);
  info(`SARIF:    ${sarifPath}`);
  info(`Markdown: ${markdownPath}`);
}
