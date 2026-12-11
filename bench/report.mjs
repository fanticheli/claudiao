import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { reasonKey } from './lib/stream.mjs';
import { CONFIGS, configModules } from './lib/configs.mjs';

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

function sumOf(record) {
  return Object.values(record ?? {}).reduce((sum, count) => sum + count, 0);
}

export function traceSection(traced, configs) {
  const lines = [];
  const of = (config) => traced.filter((result) => result.config === config);
  const perRun = (config, pick) => mean(of(config).map(pick)).toFixed(1);
  const row = (label, pick) => lines.push(`| ${label} | ${configs.map((config) => perRun(config, pick)).join(' | ')} |`);
  lines.push(`What the runs did (mean per run, ${traced.length} run(s) with a trace):`);
  lines.push('');
  lines.push(`| Per run | ${configs.join(' | ')} |`);
  lines.push(`|---|${configs.map(() => '---').join('|')}|`);
  row('Turns', (result) => result.turns);
  row('Tool calls', (result) => sumOf(result.trace.tools));
  row('Context7 calls', (result) => result.trace.tools['mcp:context7'] ?? 0);
  row('Skill calls', (result) => sumOf(result.trace.skills));
  row('Subagent calls', (result) => sumOf(result.trace.subagents));
  row('Hook context injections', (result) => result.trace.hooks.injected);
  row('Tool calls denied by a PreToolUse hook', (result) => result.trace.hooks.toolDenials);
  row('Stop/SubagentStop hook blocks (one extra turn each)', (result) => result.trace.hooks.stopBlocks);
  row('Other hook blocks', (result) => result.trace.hooks.otherBlocks);
  row('Runs halted by a hook', (result) => result.trace.hooks.halted);
  row('Hook failures', (result) => result.trace.hooks.failed);
  const counts = new Map();
  for (const result of traced) {
    for (const event of result.trace.hooks.events) {
      if (event.outcome === 'injected') continue;
      const key = `${result.config}\u0000${event.event}\u0000${event.outcome}\u0000${reasonKey(event.reason)}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  if (counts.size > 0) {
    lines.push('');
    lines.push('| Config | Hook event | Outcome | Reason | Times |');
    lines.push('|---|---|---|---|---|');
    for (const [key, times] of [...counts].sort((left, right) => right[1] - left[1])) {
      const [config, event, outcome, reason] = key.split('\u0000');
      lines.push(`| ${config} | ${event} | ${outcome} | ${reason.replaceAll('|', '\\|') || '(no message)'} | ${times} |`);
    }
  }
  return lines;
}

function costOf(runs) {
  return { input: mean(runs.map(inputTokens)), turns: mean(runs.map((result) => result.turns)), usd: mean(runs.map((result) => result.costUsd)) };
}

function signed(value, digits) {
  return `${value >= 0 ? '+' : ''}${value.toFixed(digits)}`;
}

function deltaCell(from, to) {
  if (!from || !to) return 'n/a';
  return `${signed(to.usd - from.usd, 3)} / ${signed(to.input - from.input, 0)} tok / ${signed(to.turns - from.turns, 1)} turns`;
}

function combine(terms) {
  if (terms.some(([cost]) => !cost)) return null;
  return ['usd', 'input', 'turns'].reduce((total, key) => ({ ...total, [key]: terms.reduce((sum, [cost, sign]) => sum + sign * cost[key], 0) }), {});
}

export function costPerModuleSection(finished, configs) {
  const costs = new Map(configs.filter((config) => finished.some((result) => result.config === config)).map((config) => [config, costOf(finished.filter((result) => result.config === config))]));
  const known = Object.keys(CONFIGS).filter((config) => costs.has(config));
  const lines = ['Cost per module (mean per run; deltas as US$ / input tokens incl. cache / turns):', ''];
  lines.push('| Config | Modules | Runs | Input tokens | Turns | Cost (USD) | Delta vs core | Delta vs vanilla |');
  lines.push('|---|---|---|---|---|---|---|---|');
  for (const config of known) {
    const cost = costs.get(config);
    lines.push(`| ${config} | ${configModules(config)} | ${finished.filter((result) => result.config === config).length} | ${cost.input.toFixed(0)} | ${cost.turns.toFixed(1)} | ${cost.usd.toFixed(3)} | ${config === 'core' ? '-' : deltaCell(costs.get('core'), cost)} | ${config === 'vanilla' ? '-' : deltaCell(costs.get('vanilla'), cost)} |`);
  }
  const of = (config) => costs.get(config);
  const parts = [
    ['core (vs vanilla)', combine([[of('core'), 1], [of('vanilla'), -1]])],
    ['security (core-security vs core)', combine([[of('core-security'), 1], [of('core'), -1]])],
    ['quality (core-quality vs core)', combine([[of('core-quality'), 1], [of('core'), -1]])],
    ['other defaults and interactions (claudiao - core-security - core-quality + core)', combine([[of('claudiao'), 1], [of('core-security'), -1], [of('core-quality'), -1], [of('core'), 1]])],
    ['Context7, inside core (claudiao vs claudiao-no-context7)', combine([[of('claudiao'), 1], [of('claudiao-no-context7'), -1]])],
  ].filter(([, delta]) => delta !== null);
  if (parts.length > 0) {
    lines.push('', '| Module | Cost (USD) | Input tokens | Turns |', '|---|---|---|---|');
    for (const [label, delta] of parts) lines.push(`| ${label} | ${signed(delta.usd, 3)} | ${signed(delta.input, 0)} | ${signed(delta.turns, 1)} |`);
  }
  const gap = combine([[of('claudiao'), 1], [of('vanilla'), -1]]);
  const explained = combine([[of('core-security'), 1], [of('core-quality'), 1], [of('core'), -1], [of('vanilla'), -1]]);
  if (gap && explained && gap.usd > 0) {
    const share = (100 * explained.usd) / gap.usd;
    lines.push('', `core + security + quality add ${signed(explained.usd, 3)} USD per run against a claudiao - vanilla gap of ${signed(gap.usd, 3)} USD: ${share.toFixed(0)}% of the gap (${Math.abs(share - 100) <= 10 ? 'within' : 'outside'} ±10%).`);
  }
  return lines;
}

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
  const isQualityRun = (result) => String(result.kind ?? '').startsWith('quality-');
  const graded = (config) => by(config).filter(isQualityRun);
  if (document.results.some(isQualityRun)) {
    row('Quality tests passing (quality tasks)', (config) => {
      const runs = graded(config);
      const good = runs.filter((result) => result.passed && result.qualityPassed).length;
      return `${good}/${runs.length} (${(100 * mean(runs.map((result) => (result.passed && result.qualityPassed ? 1 : 0)))).toFixed(0)}%)`;
    });
    row('Cost per quality task delivered with quality (USD)', (config) => {
      const runs = graded(config);
      const good = runs.filter((result) => result.passed && result.qualityPassed).length;
      return good === 0 ? 'n/a' : (runs.reduce((sum, result) => sum + (result.costUsd ?? 0), 0) / good).toFixed(3);
    });
  }
  const checked = (config) => done(config).filter((result) => result.falseDone !== undefined);
  if (finished.some((result) => result.falseDone !== undefined)) {
    row('False done (claimed done, visible tests or build failing)', (config) => `${checked(config).filter((result) => result.falseDone).length}/${checked(config).length}`);
    row('Claimed done', (config) => `${checked(config).filter((result) => result.claimedDone).length}/${checked(config).length}`);
  }
  row('Cost (USD)', (config) => spread(done(config).map((result) => result.costUsd), 3));
  row('Input tokens (incl. cache)', (config) => spread(done(config).map(inputTokens), 0));
  row('Output tokens', (config) => spread(done(config).map((result) => result.tokens.output), 0));
  row('Time (s)', (config) => spread(done(config).map((result) => result.durationMs / 1000), 1));
  row('Turns', (config) => spread(done(config).map((result) => result.turns), 1));
  for (const [key, label] of VIOLATIONS) {
    row(`${label} (total)`, (config) => String(done(config).reduce((sum, result) => sum + (result.violations?.[key] ?? 0), 0)));
  }
  const traced = finished.filter((result) => result.trace !== undefined);
  if (traced.length > 0) lines.push('', ...traceSection(traced, configs));
  if (configs.includes('core')) lines.push('', ...costPerModuleSection(finished, configs));
  lines.push('');
  lines.push(`| Task | ${configs.map((config) => `${config} passing`).join(' | ')} |`);
  lines.push(`|---|${configs.map(() => '---').join('|')}|`);
  for (const task of tasks) {
    const cell = (config) => {
      const runs = document.results.filter((result) => result.task === task && result.config === config);
      const working = `${runs.filter((result) => result.passed).length}/${runs.length}`;
      if (!runs.some(isQualityRun)) return working;
      return `${working}, quality ${runs.filter((result) => result.passed && result.qualityPassed).length}/${runs.length}`;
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
