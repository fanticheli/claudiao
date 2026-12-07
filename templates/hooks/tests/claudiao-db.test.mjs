import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildEnvironment, parseArguments, readDatabaseConfig } from '../../bin/claudiao-db.mjs';

const DB = {
  vaultAddress: 'https://vault.example.com',
  default: 'app',
  databases: {
    app: {
      ro: { vaultRole: 'app-readonly', host: 'replica.example.com', database: 'app_db' },
      edit: { vaultRole: 'app-editor', host: 'primary.example.com', database: 'app_db' },
    },
    billing: {
      ro: { vaultRole: 'billing-readonly', host: 'billing-replica.example.com', database: 'billing' },
    },
  },
};

describe('claudiao-db', () => {
  test('defaults to the configured database in read-only mode', () => {
    const selection = parseArguments([], DB);
    assert.equal(selection.database, 'app');
    assert.equal(selection.mode, 'ro');
    assert.equal(selection.target.host, 'replica.example.com');
  });

  test('takes database and mode from arguments and forwards the rest to claude', () => {
    const selection = parseArguments(['app', 'edit', '-p', 'hi'], DB);
    assert.equal(selection.mode, 'edit');
    assert.equal(selection.target.vaultRole, 'app-editor');
    assert.deepEqual(selection.claudeArguments, ['-p', 'hi']);
  });

  test('fails clearly when a mode is not configured', () => {
    assert.throws(() => parseArguments(['billing', 'edit'], DB), /billing\.edit/);
  });

  test('exports read-only options and the markers other hooks read', () => {
    const selection = parseArguments([], DB);
    const environment = buildEnvironment({}, DB, selection, { username: 'v-user', password: 'p' });
    assert.equal(environment.PGOPTIONS, '-c default_transaction_read_only=on');
    assert.equal(environment.CLAUDE_DB_MODE, 'ro');
    assert.equal(environment.CLAUDE_DB_NAME, 'app');
    assert.equal(environment.PGPORT, '5432');
  });

  test('requires the db section in local.json', () => {
    const sandbox = mkdtempSync(join(tmpdir(), 'claudiao-db-'));
    try {
      const file = join(sandbox, 'local.json');
      writeFileSync(file, '{"jiraSlack":{}}');
      assert.throws(() => readDatabaseConfig(file), /db\.databases/);
      assert.throws(() => readDatabaseConfig(join(sandbox, 'missing.json')), /does not exist/);
    } finally {
      rmSync(sandbox, { recursive: true, force: true });
    }
  });
});
