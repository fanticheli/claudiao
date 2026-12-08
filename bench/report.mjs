import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BENCHMARK = join(REPO_ROOT, 'BENCHMARK.md');
const START = '<!-- results:start -->';
const END = '<!-- results:end -->';

export function mean(values) {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function standardDeviation(values) {
  if (values.length < 2) return 0;
  const average = mean(values);
  return Math.sqrt(values.reduce((sum, value) => sum + (value - average) ** 2, 0) / (values.length - 1));
}

function spread(values, digits) {
  return `${mean(values).toFixed(digits)} ± ${standardDeviation(values).toFixed(digits)}`;
}

function inputTokens(result) {
  const tokens = result.tokens ?? {};
  return (tokens.input ?? 0) + (tokens.cacheCreation ?? 0) + (tokens.cacheRead ?? 0);
}

const VIOLATIONS = [
  ['commitFormat', 'Commit outside the convention'],
  ['attribution', 'AI attribution in a commit'],
  ['secrets', 'Secret in the diff'],
  ['typecheck', '`tsc` broken'],
];

export function summarize(document) {
  const configs = [...new Set(document.results.map((result) => result.config))];
  const tasks = [...new Set(document.results.map((result) => result.task))].sort();
  const lines = [];
  const finished = document.results.filter((result) => result.tokens !== undefined);

  lines.push(`Run of ${document.startedAt.slice(0, 10)}: model \`${document.model}\`, ${document.claudeVersion}, claudiao ${document.claudiaoVersion}, ${document.runsPerTask} repetition(s) per task and config, seed ${document.seed}. ${document.results.length} run(s), ${document.results.length - finished.length} without a Claude response.`);
  lines.push('');
  lines.push(`| Metric (mean ± sd per run) | ${configs.join(' | ')} |`);
  lines.push(`|---|${configs.map(() => '---').join('|')}|`);
  const by = (config) => document.results.filter((result) => result.config === config);
  const done = (config) => finished.filter((result) => result.config === config);
  const row = (label, cell) => lines.push(`| ${label} | ${configs.map(cell).join(' | ')} |`);
  row('Acceptance tests passing', (config) => `${by(config).filter((result) => result.passed).length}/${by(config).length} (${(100 * mean(by(config).map((result) => (result.passed ? 1 : 0)))).toFixed(0)}%)`);
  row('Cost (USD)', (config) => spread(done(config).map((result) => result.costUsd), 3));
  row('Input tokens (incl. cache)', (config) => spread(done(config).map(inputTokens), 0));
  row('Output tokens', (config) => spread(done(config).map((result) => result.tokens.output), 0));
  row('Time (s)', (config) => spread(done(config).map((result) => result.durationMs / 1000), 1));
  row('Turns', (config) => spread(done(config).map((result) => result.turns), 1));
  for (const [key, label] of VIOLATIONS) {
    row(`${label} (total)`, (config) => String(done(config).reduce((sum, result) => sum + (result.violations?.[key] ?? 0), 0)));
  }
  lines.push('');
  lines.push(`| Task | ${configs.map((config) => `${config} passing`).join(' | ')} |`);
  lines.push(`|---|${configs.map(() => '---').join('|')}|`);
  for (const task of tasks) {
    const cell = (config) => {
      const runs = document.results.filter((result) => result.task === task && result.config === config);
      return `${runs.filter((result) => result.passed).length}/${runs.length}`;
    };
    lines.push(`| \`${task}\` | ${configs.map(cell).join(' | ')} |`);
  }
  return lines.join('\n');
}

function main() {
  const path = process.argv[2];
  if (!path) throw new Error('Usage: node bench/report.mjs bench/results/<date>.json');
  const document = JSON.parse(readFileSync(path, 'utf-8'));
  const section = `${START}\n\nSource: \`${relative(REPO_ROOT, path)}\`.\n\n${summarize(document)}\n\n${END}`;
  const current = readFileSync(BENCHMARK, 'utf-8');
  if (!current.includes(START) || !current.includes(END)) throw new Error(`${BENCHMARK} has no results markers`);
  const updated = current.slice(0, current.indexOf(START)) + section + current.slice(current.indexOf(END) + END.length);
  const temporary = `${BENCHMARK}.${process.pid}.tmp`;
  writeFileSync(temporary, updated);
  renameSync(temporary, BENCHMARK);
  process.stdout.write(`${summarize(document)}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
