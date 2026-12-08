import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const DAILY_COLUMNS = ['date', 'npm_downloads', 'clones', 'clone_uniques', 'views', 'view_uniques', 'ci_jobs'];
export const REFERRER_COLUMNS = ['snapshot_date', 'referrer', 'views', 'uniques'];

const GITHUB_API = 'https://api.github.com';
const NPM_API = 'https://api.npmjs.org';

export function parseCsv(text) {
  const lines = text.split('\n').filter((line) => line.trim() !== '');
  if (lines.length === 0) return [];
  const header = splitCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const cells = splitCsvLine(line);
    return Object.fromEntries(header.map((column, index) => [column, cells[index] ?? '']));
  });
}

function splitCsvLine(line) {
  const cells = [];
  let current = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (quoted && char === '"' && line[index + 1] === '"') {
      current += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === ',' && !quoted) {
      cells.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells;
}

function escapeCsvCell(value) {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(columns, rows) {
  const body = rows.map((row) => columns.map((column) => escapeCsvCell(row[column])).join(','));
  return [columns.join(','), ...body].join('\n') + '\n';
}

export function mergeRows(existing, incoming, keyOf) {
  const byKey = new Map(existing.map((row) => [keyOf(row), { ...row }]));
  for (const row of incoming) {
    const key = keyOf(row);
    const defined = Object.fromEntries(Object.entries(row).filter(([, value]) => value !== undefined));
    byKey.set(key, { ...(byKey.get(key) ?? {}), ...defined });
  }
  return [...byKey.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, row]) => row);
}

export function buildDailyRows({ npmDownloads, clones, views, ciJobsByDay }) {
  const rows = new Map();
  const rowFor = (date) => {
    if (!rows.has(date)) rows.set(date, { date });
    return rows.get(date);
  };
  for (const entry of npmDownloads) rowFor(entry.day).npm_downloads = entry.downloads;
  for (const entry of clones) {
    const row = rowFor(entry.timestamp.slice(0, 10));
    row.clones = entry.count;
    row.clone_uniques = entry.uniques;
  }
  for (const entry of views) {
    const row = rowFor(entry.timestamp.slice(0, 10));
    row.views = entry.count;
    row.view_uniques = entry.uniques;
  }
  for (const [date, jobs] of ciJobsByDay) rowFor(date).ci_jobs = jobs;
  return [...rows.values()];
}

export function buildReferrerRows(snapshotDate, referrers) {
  return referrers.map((entry) => ({
    snapshot_date: snapshotDate,
    referrer: entry.referrer,
    views: entry.count,
    uniques: entry.uniques,
  }));
}

async function getJson(url, token) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'claudiao-metrics' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`GET ${url} failed with ${response.status}: ${await response.text()}`);
  }
  return response.json();
}

async function countCiJobsByDay(repository, token, sinceDate) {
  const jobsByDay = new Map();
  for (let page = 1; ; page += 1) {
    const url = `${GITHUB_API}/repos/${repository}/actions/runs?created=%3E%3D${sinceDate}&per_page=100&page=${page}`;
    const { workflow_runs: runs } = await getJson(url, token);
    for (const run of runs) {
      const jobs = await getJson(`${GITHUB_API}/repos/${repository}/actions/runs/${run.id}/jobs?filter=all&per_page=1`, token);
      const date = run.created_at.slice(0, 10);
      jobsByDay.set(date, (jobsByDay.get(date) ?? 0) + jobs.total_count);
    }
    if (runs.length < 100) return jobsByDay;
  }
}

function readCsvFile(path) {
  return existsSync(path) ? parseCsv(readFileSync(path, 'utf8')) : [];
}

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

async function main() {
  const repository = requireEnv('GITHUB_REPOSITORY');
  const trafficToken = requireEnv('TRAFFIC_TOKEN');
  const actionsToken = requireEnv('GITHUB_TOKEN');
  const packageName = requireEnv('NPM_PACKAGE');
  const metricsDir = requireEnv('METRICS_DIR');

  const today = new Date();
  const snapshotDate = today.toISOString().slice(0, 10);
  const trafficStart = new Date(today.getTime() - 14 * 86_400_000).toISOString().slice(0, 10);

  const [npm, clones, views, referrers, ciJobsByDay] = await Promise.all([
    getJson(`${NPM_API}/downloads/range/last-month/${packageName}`),
    getJson(`${GITHUB_API}/repos/${repository}/traffic/clones?per=day`, trafficToken),
    getJson(`${GITHUB_API}/repos/${repository}/traffic/views?per=day`, trafficToken),
    getJson(`${GITHUB_API}/repos/${repository}/traffic/popular/referrers`, trafficToken),
    countCiJobsByDay(repository, actionsToken, trafficStart),
  ]);

  mkdirSync(metricsDir, { recursive: true });
  const dailyPath = join(metricsDir, 'daily.csv');
  const referrersPath = join(metricsDir, 'referrers.csv');

  const daily = mergeRows(
    readCsvFile(dailyPath),
    buildDailyRows({ npmDownloads: npm.downloads, clones: clones.clones, views: views.views, ciJobsByDay }),
    (row) => row.date,
  );
  const referrerRows = mergeRows(
    readCsvFile(referrersPath),
    buildReferrerRows(snapshotDate, referrers),
    (row) => `${row.snapshot_date}|${row.referrer}`,
  );

  writeFileSync(dailyPath, toCsv(DAILY_COLUMNS, daily));
  writeFileSync(referrersPath, toCsv(REFERRER_COLUMNS, referrerRows));
  process.stdout.write(`${JSON.stringify({ event: 'metrics_collected', dailyRows: daily.length, referrerRows: referrerRows.length })}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((error) => {
    process.stderr.write(`${JSON.stringify({ event: 'metrics_failed', message: error.message })}\n`);
    process.exit(1);
  });
}
