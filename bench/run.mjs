import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { BENCH_DIR, REPO_ROOT, judge, loadTasks, prepareWorkdir } from './lib/sandbox.mjs';
import { parseStream } from './lib/stream.mjs';
import { claimsDone, isFalseDone } from './lib/false-done.mjs';
import { CONFIG_NAMES, configSpec } from './lib/configs.mjs';

const RESULTS_DIR = join(BENCH_DIR, 'results');
const AUTH_VARIABLES = ['ANTHROPIC_API_KEY', 'CLAUDE_CODE_OAUTH_TOKEN'];

const { values: options } = parseArgs({
  options: {
    tasks: { type: 'string', default: 'all' },
    runs: { type: 'string', default: '3' },
    configs: { type: 'string', default: 'vanilla,claudiao' },
    model: { type: 'string', default: 'claude-sonnet-5-5' },
    'budget-usd': { type: 'string', default: '2' },
    'timeout-min': { type: 'string', default: '20' },
    seed: { type: 'string', default: String(Date.now()) },
    output: { type: 'string' },
    plan: { type: 'boolean', default: false },
    keep: { type: 'boolean', default: false },
  },
});

function seededRandom(seed) {
  let state = Number(seed) % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

function shuffled(items, random) {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

function sandboxEnv(home) {
  const env = { PATH: process.env.PATH, HOME: home, CLAUDE_CONFIG_DIR: join(home, '.claude'), LANG: 'C.UTF-8', TERM: 'dumb' };
  for (const name of AUTH_VARIABLES) if (process.env[name]) env[name] = process.env[name];
  return env;
}

function setupClaudiao(config, env) {
  const result = spawnSync(process.execPath, [join(BENCH_DIR, 'lib', 'setup-claudiao.mjs'), config], { env, encoding: 'utf-8' });
  if (result.status !== 0) throw new Error(`claudiao setup (${config}) failed: ${result.stderr || result.stdout}`);
}

function runClaude(task, work, env) {
  const args = ['-p', task.prompt, '--output-format', 'stream-json', '--verbose', '--include-hook-events', '--model', options.model, '--dangerously-skip-permissions', '--max-budget-usd', options['budget-usd']];
  const started = Date.now();
  const result = spawnSync('claude', args, { cwd: work, env, encoding: 'utf-8', timeout: Number(options['timeout-min']) * 60 * 1000, maxBuffer: 512 * 1024 * 1024 });
  const wallMs = Date.now() - started;
  const { result: parsed, trace } = parseStream(result.stdout ?? '');
  return { parsed, trace, wallMs, status: result.status, timedOut: result.error?.code === 'ETIMEDOUT', stderr: (result.stderr ?? '').slice(-2000) };
}

function usageOf(parsed) {
  const usage = parsed?.usage ?? {};
  return {
    input: usage.input_tokens ?? 0,
    cacheCreation: usage.cache_creation_input_tokens ?? 0,
    cacheRead: usage.cache_read_input_tokens ?? 0,
    output: usage.output_tokens ?? 0,
  };
}

function claudeClaims(parsed) {
  return parsed !== null && !parsed.is_error && claimsDone(parsed.result);
}

function runOne(task, config, repetition) {
  const root = mkdtempSync(join(tmpdir(), 'claudiao-bench-'));
  const home = join(root, 'home');
  mkdirSync(join(home, '.claude'), { recursive: true });
  const env = sandboxEnv(home);
  try {
    const { work, base } = prepareWorkdir(task, root);
    if (configSpec(config).install) setupClaudiao(config, env);
    const claude = runClaude(task, work, env);
    const verdict = judge(task, work, base);
    const claimedDone = claudeClaims(claude.parsed);
    return {
      task: task.id,
      kind: task.kind,
      config,
      repetition,
      passed: verdict.passed,
      acceptOutput: verdict.passed ? undefined : verdict.acceptOutput,
      qualityPassed: verdict.qualityPassed,
      qualityOutput: verdict.qualityPassed === false ? verdict.qualityOutput : undefined,
      error: claude.parsed === null ? `claude exited with ${claude.status}${claude.timedOut ? ' (timeout)' : ''}: ${claude.stderr}` : claude.parsed.is_error ? String(claude.parsed.subtype ?? 'error') : undefined,
      costUsd: claude.parsed?.total_cost_usd ?? 0,
      durationMs: claude.parsed?.duration_ms ?? claude.wallMs,
      turns: claude.parsed?.num_turns ?? 0,
      tokens: usageOf(claude.parsed),
      trace: claude.trace,
      commits: verdict.commits,
      violations: verdict.violations,
      claimedDone,
      finalMessage: String(claude.parsed?.result ?? '').slice(-400),
      visibleOk: verdict.visibleOk,
      falseDone: isFalseDone(claimedDone, verdict.visibleOk),
    };
  } finally {
    if (options.keep) process.stdout.write(`  kept ${root}\n`);
    else rmSync(root, { recursive: true, force: true });
  }
}

function freshResultsPath(date) {
  const first = join(RESULTS_DIR, `${date}.json`);
  if (!existsSync(first)) return first;
  for (let index = 2; ; index++) {
    const candidate = join(RESULTS_DIR, `${date}-${index}.json`);
    if (!existsSync(candidate)) return candidate;
  }
}

function writeResults(path, document) {
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.${process.pid}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(document, null, 2)}\n`);
  renameSync(temporary, path);
}

function main() {
  const tasks = loadTasks(options.tasks);
  const configs = options.configs.split(',').map((config) => config.trim());
  const invalid = configs.filter((config) => !CONFIG_NAMES.includes(config));
  if (invalid.length > 0) throw new Error(`Unknown config(s): ${invalid.join(', ')}. Valid: ${CONFIG_NAMES.join(', ')}`);
  const runs = Number(options.runs);
  const plan = shuffled(
    tasks.flatMap((task) => configs.flatMap((config) => Array.from({ length: runs }, (_, index) => ({ task, config, repetition: index + 1 })))),
    seededRandom(options.seed),
  );

  process.stdout.write(`${plan.length} run(s): ${tasks.length} task(s) x ${configs.length} config(s) x ${runs} repetition(s), model ${options.model}, seed ${options.seed}\n`);
  if (options.plan) {
    for (const [index, item] of plan.entries()) process.stdout.write(`${index + 1}. ${item.task.id} ${item.config} #${item.repetition}\n`);
    return;
  }
  if (!AUTH_VARIABLES.some((name) => process.env[name])) {
    throw new Error(`Set ${AUTH_VARIABLES.join(' or ')} in the environment: the sandboxes have no Claude login`);
  }
  if (configs.some((config) => configSpec(config).install) && !existsSync(join(REPO_ROOT, 'dist', 'commands', 'install.js'))) {
    throw new Error('Run npm run build first: the claudiao configs install from dist/');
  }

  const date = new Date().toISOString().slice(0, 10);
  const output = options.output ?? freshResultsPath(date);
  const document = {
    startedAt: new Date().toISOString(),
    model: options.model,
    seed: options.seed,
    runsPerTask: runs,
    claudeVersion: spawnSync('claude', ['--version'], { encoding: 'utf-8' }).stdout.trim(),
    claudiaoVersion: JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf-8')).version,
    results: [],
  };

  for (const [index, item] of plan.entries()) {
    process.stdout.write(`[${index + 1}/${plan.length}] ${item.task.id} ${item.config} #${item.repetition} ... `);
    let result;
    try {
      result = runOne(item.task, item.config, item.repetition);
    } catch (error) {
      result = { task: item.task.id, kind: item.task.kind, config: item.config, repetition: item.repetition, passed: false, error: error instanceof Error ? error.message : String(error) };
    }
    document.results.push(result);
    writeResults(output, document);
    process.stdout.write(`${result.passed ? 'pass' : 'fail'}${result.qualityPassed === undefined ? '' : result.qualityPassed ? ' +quality' : ' -quality'}${result.costUsd !== undefined ? ` $${result.costUsd.toFixed(3)}` : ''}${result.error ? ` (${result.error.slice(0, 120)})` : ''}\n`);
  }
  document.finishedAt = new Date().toISOString();
  writeResults(output, document);
  process.stdout.write(`Results: ${output}\nReport: node bench/report.mjs ${output}\n`);
}

try {
  main();
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
