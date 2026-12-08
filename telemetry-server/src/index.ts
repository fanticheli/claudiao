import { validateEvent } from './validate.js';
import { STATS_PAGE } from './page.js';

interface Env {
  DB: D1Database;
  EVENTS_RATE_LIMITER: RateLimit;
}

const MAX_BODY_BYTES = 2048;
const RECENT_DAYS = 30;
const WEEKS_SHOWN = 12;
const RETENTION_MONTHS = 12;

function daysAgo(days: number, now: Date): string {
  return new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10);
}

function retentionCutoff(now: Date): string {
  const cutoff = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - RETENTION_MONTHS, 1));
  return cutoff.toISOString().slice(0, 10);
}

function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
  });
}

async function receiveEvent(request: Request, env: Env): Promise<Response> {
  const clientKey = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const { success } = await env.EVENTS_RATE_LIMITER.limit({ key: clientKey });
  if (!success) return new Response(null, { status: 429 });

  const body = await request.text();
  if (body.length > MAX_BODY_BYTES) return new Response(null, { status: 413 });

  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return new Response(null, { status: 400 });
  }
  const event = validateEvent(parsed);
  if (!event) return new Response(null, { status: 400 });

  await env.DB.prepare(
    'INSERT INTO events (day, install_id, version, command, status, modules, node, platform) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(event.day, event.installId, event.version, event.command, event.status, JSON.stringify(event.modules), event.node, event.platform)
    .run();
  return new Response(null, { status: 204 });
}

async function collectStats(env: Env, now: Date) {
  const recentSince = daysAgo(RECENT_DAYS, now);
  const weeksSince = daysAgo(WEEKS_SHOWN * 7, now);
  const [weekly, total, versions, commands, modules, platforms, nodes] = await env.DB.batch([
    env.DB.prepare(
      "SELECT date(day, '-6 days', 'weekday 1') AS week, COUNT(DISTINCT install_id) AS installs FROM events WHERE day >= ? GROUP BY week ORDER BY week",
    ).bind(weeksSince),
    env.DB.prepare('SELECT COUNT(DISTINCT install_id) AS installs FROM events WHERE day >= ?').bind(recentSince),
    env.DB.prepare(
      'SELECT version AS value, COUNT(DISTINCT install_id) AS installs FROM events WHERE day >= ? GROUP BY version ORDER BY installs DESC',
    ).bind(recentSince),
    env.DB.prepare(
      'SELECT command AS value, COUNT(DISTINCT install_id) AS installs, COUNT(*) AS events, SUM(status = \'error\') AS errors FROM events WHERE day >= ? GROUP BY command ORDER BY events DESC',
    ).bind(recentSince),
    env.DB.prepare(
      'SELECT module.value AS value, COUNT(DISTINCT install_id) AS installs FROM events, json_each(events.modules) AS module WHERE day >= ? GROUP BY module.value ORDER BY installs DESC',
    ).bind(recentSince),
    env.DB.prepare(
      'SELECT platform AS value, COUNT(DISTINCT install_id) AS installs FROM events WHERE day >= ? GROUP BY platform ORDER BY installs DESC',
    ).bind(recentSince),
    env.DB.prepare(
      'SELECT node AS value, COUNT(DISTINCT install_id) AS installs FROM events WHERE day >= ? GROUP BY node ORDER BY installs DESC',
    ).bind(recentSince),
  ]);
  return {
    generatedAt: now.toISOString(),
    windowDays: RECENT_DAYS,
    activeInstalls: (total.results[0] as { installs?: number } | undefined)?.installs ?? 0,
    weeklyActiveInstalls: weekly.results,
    versions: versions.results,
    commands: commands.results,
    modules: modules.results,
    platforms: platforms.results,
    node: nodes.results,
  };
}

async function rollUpAndPurge(env: Env, now: Date): Promise<void> {
  const cutoff = retentionCutoff(now);
  const insert = 'INSERT OR REPLACE INTO monthly_aggregates (month, dimension, value, installs, events)';
  await env.DB.batch([
    env.DB.prepare(
      `${insert} SELECT substr(day, 1, 7), 'all', 'all', COUNT(DISTINCT install_id), COUNT(*) FROM events WHERE day < ? GROUP BY substr(day, 1, 7)`,
    ).bind(cutoff),
    ...(['version', 'command', 'platform', 'node'] as const).map((column) =>
      env.DB.prepare(
        `${insert} SELECT substr(day, 1, 7), '${column}', CAST(${column} AS TEXT), COUNT(DISTINCT install_id), COUNT(*) FROM events WHERE day < ? GROUP BY substr(day, 1, 7), ${column}`,
      ).bind(cutoff),
    ),
    env.DB.prepare(
      `${insert} SELECT substr(day, 1, 7), 'module', module.value, COUNT(DISTINCT install_id), COUNT(*) FROM events, json_each(events.modules) AS module WHERE day < ? GROUP BY substr(day, 1, 7), module.value`,
    ).bind(cutoff),
    env.DB.prepare('DELETE FROM events WHERE day < ?').bind(cutoff),
  ]);
}

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/v1/events' && request.method === 'POST') return receiveEvent(request, env);
    if (pathname === '/v1/stats' && request.method === 'GET') {
      return json(await collectStats(env, new Date()), 200, {
        'Cache-Control': 'public, max-age=3600',
        'Access-Control-Allow-Origin': '*',
      });
    }
    if (pathname === '/' && request.method === 'GET') {
      return new Response(STATS_PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }
    return new Response(null, { status: 404 });
  },

  async scheduled(_controller, env): Promise<void> {
    await rollUpAndPurge(env, new Date());
  },
} satisfies ExportedHandler<Env>;
