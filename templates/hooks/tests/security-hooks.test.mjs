import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decide as decideGitleaks, commitDirectory } from '../claudiao-gitleaks.mjs';
import { hasCredentialUrl } from '../claudiao-prompt-credential-guard.mjs';
import { decide as decideRedteam, isOffensive, extractHosts, hasMassTarget } from '../claudiao-redteam-guard.mjs';
import {
  REPLACEMENT, buildMatcher, classifySecrets, collectSecrets, encodedVariants, looksLikeSecret, redact, redactFile, redactText, redactTranscript,
} from '../claudiao-redact-secrets.mjs';

const HOOKS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('gitleaks hook', () => {
  let sandbox;
  let originalPath;
  beforeEach(() => {
    sandbox = mkdtempSync(join(tmpdir(), 'claudiao-gitleaks-'));
    mkdirSync(join(sandbox, 'bin'));
    originalPath = process.env.PATH;
    process.env.PATH = `${join(sandbox, 'bin')}:/usr/bin:/bin`;
  });
  afterEach(() => {
    process.env.PATH = originalPath;
    rmSync(sandbox, { recursive: true, force: true });
  });

  const fakeGitleaks = (exitCode) => {
    const path = join(sandbox, 'bin', 'gitleaks');
    writeFileSync(path, `#!/bin/sh\necho "Finding: REDACTED in app.ts"\nexit ${exitCode}\n`);
    chmodSync(path, 0o755);
  };
  const commit = (command) => ({ tool_name: 'Bash', cwd: sandbox, tool_input: { command } });

  test('ignores commands that are not git commit', () => {
    fakeGitleaks(1);
    assert.equal(decideGitleaks(commit('git status')), null);
    assert.equal(decideGitleaks(commit('echo "git commit"')), null);
  });

  test('only warns when gitleaks is not installed', () => {
    const output = decideGitleaks(commit('git commit -m "feat: x"'));
    assert.equal(output.hookSpecificOutput.permissionDecision, undefined);
    assert.match(output.systemMessage, /gitleaks is not installed/);
  });

  test('denies the commit when gitleaks finds a leak', () => {
    fakeGitleaks(1);
    const output = decideGitleaks(commit('git add . && git commit -m "feat: x"'));
    assert.equal(output.hookSpecificOutput.permissionDecision, 'deny');
    assert.match(output.hookSpecificOutput.permissionDecisionReason, /REDACTED/);
  });

  test('allows the commit when gitleaks is clean', () => {
    fakeGitleaks(0);
    assert.equal(decideGitleaks(commit('git commit -m "feat: x"')), null);
  });

  test('scans the directory given with git -C', () => {
    assert.equal(commitDirectory('git -C ../other commit -m x', '/work/repo'), '/work/other');
    assert.equal(commitDirectory('sudo git commit -m x', '/work/repo'), '/work/repo');
  });
});

describe('prompt credential guard', () => {
  test('flags a connection string with a real password', () => {
    assert.equal(hasCredentialUrl('use postgres://app:S3cretValue9@db.example.com:5432/app'), true);
  });

  test('ignores placeholders and env references', () => {
    assert.equal(hasCredentialUrl('postgres://app:<senha>@host/db'), false);
    assert.equal(hasCredentialUrl('postgres://app:${PGPASSWORD}@host/db'), false);
    assert.equal(hasCredentialUrl('postgres://app:****@host/db'), false);
  });

  test('blocks the prompt with exit 2 when run as a hook', () => {
    const result = spawnSync('node', [join(HOOKS_DIR, 'claudiao-prompt-credential-guard.mjs')], {
      input: JSON.stringify({ prompt: 'mysql://root:Abc123456789@localhost/app' }),
      encoding: 'utf-8',
    });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /Credential detected/);
  });
});

describe('redact-secrets hook', () => {
  test('masks a secret in the session transcript', () => {
    const sandbox = mkdtempSync(join(tmpdir(), 'claudiao-redact-'));
    try {
      const transcript = join(sandbox, 'session.jsonl');
      writeFileSync(transcript, `${JSON.stringify({ text: 'postgresql://user:Xk9vQ2mLp7RtZ4@host/db' })}\n`);
      const result = spawnSync('node', [join(HOOKS_DIR, 'claudiao-redact-secrets.mjs')], {
        input: JSON.stringify({ transcript_path: transcript }),
        encoding: 'utf-8',
      });
      assert.equal(result.status, 0);
      const content = readFileSync(transcript, 'utf-8');
      assert.doesNotMatch(content, /Xk9vQ2mLp7RtZ4/);
      assert.match(content, /\[REDACTED\]/);
    } finally {
      rmSync(sandbox, { recursive: true, force: true });
    }
  });
});

const secret = (...parts) => parts.join('');

describe('redact-secrets patterns', () => {
  test('finds PGPASSWORD values, quoted or not', () => {
    assert.deepEqual([...collectSecrets(`PGPASSWORD=${secret('Ab12cd34', 'EF56')} psql`)], ['Ab12cd34EF56']);
    assert.deepEqual([...collectSecrets(`PGPASSWORD='${secret('Ab12cd34', 'EF!x')}' psql`)], ['Ab12cd34EF!x']);
  });

  test('finds PASSWORD, PASSWD, SECRET_ACCESS_KEY, API_KEY and AUTH_TOKEN assignments', () => {
    const text = [
      `export DB_PASSWORD="${secret('s3cr3t', 'Value99')}"`,
      `AWS_SECRET_ACCESS_KEY=${secret('wJalrXUtnFEMI/', 'K7MDENG')}`,
      `MY_API_KEY_PROD=${secret('abcdEFGH', '1234ijkl')}&x=1`,
      `GITHUB_AUTH_TOKEN=${secret('ghp1234', 'ABCDefgh')}`,
      `PASSWD=${secret('Abcdefgh', '12')})`,
    ].join('\n');
    assert.deepEqual([...collectSecrets(text)].sort(), [
      'Abcdefgh12', 'abcdEFGH1234ijkl', 'ghp1234ABCDefgh', 's3cr3tValue99', 'wJalrXUtnFEMI/K7MDENG',
    ]);
  });

  test('finds password= query parameters', () => {
    assert.deepEqual([...collectSecrets(`url?password=${secret('Zz9yY8', 'xX7wW6')};next`)], ['Zz9yY8xX7wW6']);
  });

  test('finds the password of database and broker URLs, raw and percent-decoded', () => {
    assert.deepEqual([...collectSecrets(`postgresql://user:${secret('Xk9vQ2', 'mLp7RtZ4')}@host/db`)], ['Xk9vQ2mLp7RtZ4']);
    assert.deepEqual(
      [...collectSecrets(`mongodb+srv://admin:${secret('p%40ssW0rd', '%21xyz')}@cluster/db`)].sort(),
      ['p%40ssW0rd%21xyz', 'p@ssW0rd!xyz'],
    );
    for (const scheme of ['postgres', 'redshift', 'mysql', 'redis', 'amqp', 'amqps']) {
      assert.equal(collectSecrets(`${scheme}://u:${secret('Tr0ub4', 'dor-3x')}@h`).size, 1, scheme);
    }
  });

  test('ignores placeholders, short values and single-class values', () => {
    const placeholders = ['your_password_here', '${DB_PASS}', '$DB_PASS', 'process.env.API_KEY_VALUE', '<the-password>', 'changeme123', 'vault-read-1234', 'arn:aws:ssm:1234'];
    for (const value of placeholders) assert.equal(looksLikeSecret(value), false, value);
    assert.equal(looksLikeSecret('Ab1-short'), false);
    assert.equal(looksLikeSecret('onlylowercaseletters'), false);
    assert.equal(looksLikeSecret(secret('Xk9vQ2', 'mLp7')), true);
  });

  test('skips text without any trigger word', () => {
    assert.equal(collectSecrets(`nothing to see here, ${secret('Xk9vQ2', 'mLp7RtZ4')}`).size, 0);
  });

  test('strips trailing backslashes and parentheses from a match', () => {
    assert.deepEqual([...collectSecrets(`PASSWD=${secret('Abcdefgh', '12')})\\\\ x`)], ['Abcdefgh12']);
  });
});

describe('redact-secrets kinds', () => {
  test('names the kind of each distinct secret and counts every occurrence', () => {
    const url = secret('Xk9vQ2', 'mLp7RtZ4');
    const key = secret('Ab12cd34', 'EF56gh');
    const text = `postgresql://u:${url}@h/db API_KEY=${key} ${url}`;
    assert.deepEqual(Object.fromEntries(classifySecrets(text)), { [key]: 'env-secret', [url]: 'connection-url' });
    const plan = redactText(text);
    assert.equal(plan.count, 3);
    assert.deepEqual(plan.kinds, { 'connection-url': 1, 'env-secret': 1 });
    assert.ok(!plan.text.includes(url) && !plan.text.includes(key));
  });
});

describe('redact-secrets GitHub tokens', () => {
  test('finds classic and fine-grained tokens by their prefix, even with placeholder-like text inside', () => {
    const classic = `ghp_${'Ab1'.repeat(10)}test`;
    const fineGrained = `github_pat_${'11ASP7'.repeat(4)}_${'Zx9'.repeat(18)}`;
    const text = `token ${classic} and "${fineGrained}"`;
    assert.deepEqual(Object.fromEntries(classifySecrets(text)), { [classic]: 'github-token', [fineGrained]: 'github-token' });
    const plan = redactText(text);
    assert.equal(plan.count, 2);
    assert.ok(!plan.text.includes(classic) && !plan.text.includes(fineGrained));
  });

  test('ignores the bare prefixes and short look-alikes', () => {
    assert.equal(collectSecrets('use a github_pat_ or ghp_ token, e.g. ghp_short123').size, 0);
  });
});

describe('redact-secrets masking', () => {
  test('builds the raw, JSON-escaped and double-escaped variants, longest first', () => {
    const value = secret('Qw3"rTy', '!uiop9');
    const variants = encodedVariants(value);
    assert.ok(variants.includes(value));
    assert.ok(variants.includes('Qw3\\"rTy!uiop9'));
    assert.ok(variants.includes('Qw3\\\\\\"rTy!uiop9'));
    for (let index = 1; index < variants.length; index++) assert.ok(variants[index - 1].length >= variants[index].length);
  });

  test('masks non-ASCII secrets written raw, JSON-escaped or as \\u escapes', () => {
    const value = secret('Ünïcödé-', 'Sécrèt-99');
    const unicodeEscaped = JSON.stringify(value).replace(/[^\x00-\x7f]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`);
    const { text, count } = redact(`${value} ${JSON.stringify(value)} ${unicodeEscaped}`, buildMatcher(new Set([value])));
    assert.equal(count, 3);
    assert.doesNotMatch(text, /cr.t-99/);
  });

  test('counts every occurrence it replaces', () => {
    const { text, count } = redact('a KEY b KEY c', ['KEY']);
    assert.equal(count, 2);
    assert.equal(text, `a ${REPLACEMENT} b ${REPLACEMENT} c`);
  });
});

describe('redact-secrets files', () => {
  let sandbox;
  beforeEach(() => {
    sandbox = mkdtempSync(join(tmpdir(), 'claudiao-redact-file-'));
  });
  afterEach(() => {
    rmSync(sandbox, { recursive: true, force: true });
  });

  test('rewrites the file atomically, keeps its mode and leaves no temp file behind', () => {
    const file = join(sandbox, 'session.jsonl');
    writeFileSync(file, `PGPASSWORD=${secret('Ab12cd34', 'EF56')} psql\n`);
    chmodSync(file, 0o600);
    assert.equal(redactFile(file), 1);
    assert.equal(readFileSync(file, 'utf-8'), `PGPASSWORD=${REPLACEMENT} psql\n`);
    assert.equal(statSync(file).mode & 0o777, 0o600);
    assert.deepEqual(readdirSync(sandbox), ['session.jsonl']);
  });

  test('does not touch a file without secrets or a file that is not valid UTF-8', () => {
    const clean = join(sandbox, 'clean.jsonl');
    const binary = join(sandbox, 'blob.bin');
    const binaryContent = Buffer.concat([Buffer.from(`PGPASSWORD=${secret('Ab12cd34', 'EF56')} `), Buffer.from([0xff, 0xfe])]);
    writeFileSync(clean, 'hello\n');
    writeFileSync(binary, binaryContent);
    assert.equal(redactFile(clean), 0);
    assert.equal(redactFile(binary), 0);
    assert.ok(readFileSync(binary).equals(binaryContent));
  });

  test('ignores a payload that is not JSON, has no transcript or points to a missing file', () => {
    assert.deepEqual(redactTranscript('not json'), { ok: true, count: 0 });
    assert.deepEqual(redactTranscript('{}'), { ok: true, count: 0 });
    assert.deepEqual(redactTranscript(JSON.stringify({ transcript_path: join(sandbox, 'missing.jsonl') })), { ok: true, count: 0 });
  });
});

describe('red team guard hook', () => {
  const bash = (command) => ({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command } });
  const allowlist = new Set(['lab.internal']);
  const run = (command) => decideRedteam(bash(command), { allowlist });
  const denied = (output) => output?.hookSpecificOutput?.permissionDecision === 'deny';

  test('recognizes offensive tooling and attack payloads', () => {
    assert.equal(isOffensive('sqlmap -u http://127.0.0.1:3000/search?q=1'), true);
    assert.equal(isOffensive(`curl "http://127.0.0.1:3000/search?q=1' OR '1'='1"`), true);
    assert.equal(isOffensive('curl -s http://127.0.0.1:3000/health'), false);
  });

  test('extracts target hosts from urls and host:port tokens', () => {
    assert.deepEqual(extractHosts('sqlmap -u http://127.0.0.1:3000/x').sort(), ['127.0.0.1']);
    assert.ok(extractHosts('nmap lab.internal:3000').includes('lab.internal'));
  });

  test('allows an attack against loopback', () => {
    assert.equal(run('sqlmap -u http://127.0.0.1:3000/search?q=1'), null);
  });

  test('allows an attack against an allowlisted host', () => {
    assert.equal(run('nikto -h http://lab.internal:3000'), null);
  });

  test('blocks an attack against a host outside the allowlist', () => {
    assert.ok(denied(run('sqlmap -u http://example.com/login')));
  });

  test('blocks offensive commands with no resolvable target', () => {
    assert.ok(denied(run('sqlmap --wizard')));
  });

  test('blocks denial-of-service tooling even against loopback', () => {
    assert.ok(denied(run('slowloris 127.0.0.1')));
    assert.ok(denied(run('nmap --flood 127.0.0.1')));
  });

  test('blocks mass targeting', () => {
    assert.equal(hasMassTarget('nmap 10.0.0.0/24'), true);
    assert.ok(denied(run('nmap 10.0.0.0/24')));
  });

  test('does not read a file argument as a target host', () => {
    assert.deepEqual(extractHosts('ffuf -w common.txt -u http://127.0.0.1:3000/FUZZ'), ['127.0.0.1']);
    assert.equal(run('ffuf -w common.txt -u http://127.0.0.1:3000/FUZZ'), null);
    assert.equal(run('sqlmap -u http://127.0.0.1:3000/x --dump-format=CSV -o out.json'), null);
  });

  test('ignores non-offensive commands and non-Bash tools', () => {
    assert.equal(run('curl -s http://example.com/health'), null);
    assert.equal(decideRedteam({ hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: {} }, { allowlist }), null);
  });
});
