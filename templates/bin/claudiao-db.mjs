#!/usr/bin/env node
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const MODES = new Set(['ro', 'edit']);
const DEFAULT_PORT = 5432;
const DEFAULT_SSL_MODE = 'require';
const DEFAULT_LOGIN_METHOD = 'oidc';
const READ_ONLY_OPTIONS = '-c default_transaction_read_only=on';
const EDIT_OPTIONS = '-c statement_timeout=120s -c lock_timeout=5s';

export function localConfigPath() {
  return process.env.CLAUDIAO_LOCAL_CONFIG ?? join(homedir(), '.claudiao', 'local.json');
}

export function readDatabaseConfig(path = localConfigPath()) {
  if (!existsSync(path)) throw new Error(`${path} não existe. Copie o local.example.json do claudiao e preencha a seção "db".`);
  const config = JSON.parse(readFileSync(path, 'utf-8'));
  const db = config?.db;
  if (!db || typeof db !== 'object' || !db.databases || typeof db.databases !== 'object') {
    throw new Error(`${path} não tem a seção "db.databases".`);
  }
  if (typeof db.vaultAddress !== 'string' || db.vaultAddress === '') throw new Error('db.vaultAddress não definido no local.json.');
  return db;
}

export function parseArguments(argv, db) {
  const names = Object.keys(db.databases);
  let database = typeof db.default === 'string' ? db.default : names[0];
  let mode = 'ro';
  const rest = [...argv];
  if (rest.length > 0 && names.includes(rest[0])) database = rest.shift();
  if (rest.length > 0 && MODES.has(rest[0])) mode = rest.shift();
  const target = db.databases[database]?.[mode];
  if (!target || typeof target.vaultRole !== 'string' || typeof target.host !== 'string' || typeof target.database !== 'string') {
    throw new Error(`db.databases.${database}.${mode} precisa de vaultRole, host e database no local.json.`);
  }
  return { database, mode, target, claudeArguments: rest };
}

export function buildEnvironment(base, db, selection, credentials) {
  return {
    ...base,
    VAULT_ADDR: db.vaultAddress,
    PGUSER: credentials.username,
    PGPASSWORD: credentials.password,
    PGHOST: selection.target.host,
    PGPORT: String(db.port ?? DEFAULT_PORT),
    PGDATABASE: selection.target.database,
    PGSSLMODE: db.sslMode ?? DEFAULT_SSL_MODE,
    PGOPTIONS: selection.mode === 'edit' ? EDIT_OPTIONS : READ_ONLY_OPTIONS,
    CLAUDE_DB_MODE: selection.mode,
    CLAUDE_DB_NAME: selection.database,
  };
}

function ensureVaultSession(db, environment) {
  const lookup = spawnSync('vault', ['token', 'lookup'], { env: environment, stdio: 'ignore' });
  if (lookup.error) throw new Error('CLI do vault não encontrada no PATH.');
  if (lookup.status === 0) return;
  const method = db.vaultLoginMethod ?? DEFAULT_LOGIN_METHOD;
  process.stderr.write(`Sessão do Vault expirada ou ausente. Abrindo o login (${method})...\n`);
  const loginArguments = ['login', `-method=${method}`, '-no-print'];
  if (typeof db.vaultLoginRole === 'string' && db.vaultLoginRole !== '') loginArguments.push(`role=${db.vaultLoginRole}`);
  const login = spawnSync('vault', loginArguments, { env: environment, stdio: ['inherit', 'ignore', 'inherit'] });
  if (login.status !== 0) throw new Error('Login no Vault falhou.');
}

function readCredentials(vaultRole, environment) {
  const read = spawnSync('vault', ['read', '-format=json', `database/creds/${vaultRole}`], {
    env: environment,
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  if (read.status !== 0) throw new Error(`vault read database/creds/${vaultRole} falhou.`);
  const data = JSON.parse(read.stdout)?.data;
  if (typeof data?.username !== 'string' || typeof data?.password !== 'string') throw new Error('Resposta do Vault sem username/password.');
  return { username: data.username, password: data.password };
}

function banner(selection) {
  const title = selection.mode === 'edit'
    ? `PRODUÇÃO: ${selection.database.toUpperCase()} em modo ESCRITA (edit)`
    : `${selection.database.toUpperCase()} em modo LEITURA (ro)`;
  const color = process.stderr.isTTY ? (selection.mode === 'edit' ? '\u001b[1;37;41m' : '\u001b[1;30;42m') : '';
  const reset = process.stderr.isTTY ? '\u001b[0m' : '';
  const line = '='.repeat(62);
  process.stderr.write(`${color}${line}\n  ${title}\n  ${selection.target.host} / ${selection.target.database}\n${line}${reset}\n`);
}

function main() {
  try {
    const db = readDatabaseConfig();
    const selection = parseArguments(process.argv.slice(2), db);
    const vaultEnvironment = { ...process.env, VAULT_ADDR: db.vaultAddress };
    ensureVaultSession(db, vaultEnvironment);
    const credentials = readCredentials(selection.target.vaultRole, vaultEnvironment);
    const environment = buildEnvironment(process.env, db, selection, credentials);
    banner(selection);
    const claude = spawnSync('claude', selection.claudeArguments, { env: environment, stdio: 'inherit' });
    process.exit(claude.status ?? 1);
  } catch (err) {
    process.stderr.write(`claudiao-db: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }
}

function invokedDirectly() {
  try {
    return fileURLToPath(import.meta.url) === realpathSync(process.argv[1]);
  } catch {
    return false;
  }
}

if (invokedDirectly()) main();
