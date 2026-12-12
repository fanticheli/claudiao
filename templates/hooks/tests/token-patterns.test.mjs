import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { findCredentials } from '../claudiao-credentials.mjs';
import { classifySecrets, collectSecrets, redactText } from '../claudiao-redact-secrets.mjs';
import { TOKEN_PATTERNS } from '../lib/token-patterns.mjs';

const fakeTokens = [
  { name: 'AWS key', kind: 'aws-key', value: 'AK' + 'IA' + 'Q7ZT3W'.repeat(2) + 'K4MN' },
  { name: 'GitHub token', kind: 'github-token', value: 'gh' + 'p_' + 'Zq8'.repeat(12) },
  { name: 'GitLab token', kind: 'gitlab-token', value: 'gl' + 'pat-' + 'Rk7_w'.repeat(5) },
  { name: 'Vault token', kind: 'vault-token', value: 'hv' + 's.' + 'Mn4Pq'.repeat(5) },
  { name: 'Slack token', kind: 'slack-token', value: 'xo' + 'xb-' + '1234-' + 'Lp9Wd'.repeat(3) },
  { name: 'Anthropic key', kind: 'anthropic-key', value: 'sk' + '-ant-' + 'api03-' + 'Hj6Ty'.repeat(5) },
];

const realShapedTokens = [
  { name: 'AWS key', kind: 'aws-key', label: 'temporary STS key (ASIA)', value: 'AS' + 'IA' + 'Q7ZT3W'.repeat(2) + 'K4MN' },
  { name: 'Anthropic key', kind: 'anthropic-key', label: 'base64url body with _ and -', value: 'sk' + '-ant-' + 'api03-' + 'Hj6_Ty-'.repeat(12) + 'Qw_9AA' },
];

describe('shared token patterns', () => {
  test('the fixtures cover every pattern in the shared list', () => {
    assert.deepEqual(fakeTokens.map(({ name }) => name), TOKEN_PATTERNS.map(({ name }) => name));
  });

  for (const { name, kind, value } of fakeTokens) {
    test(`${name}: blocked by the credentials hook and masked by the redactor`, () => {
      const command = `curl -H "x-token: x" https://api.local --data token=${value}`;
      assert.ok(findCredentials(command).includes(name));
      const transcript = JSON.stringify({ message: { content: `run ${command}` } });
      assert.equal(classifySecrets(transcript).get(value), kind);
      const plan = redactText(transcript);
      assert.ok(plan.count >= 1);
      assert.ok(!plan.text.includes(value));
      assert.equal(plan.kinds[kind], 1);
    });
  }

  for (const { name, kind, label, value } of realShapedTokens) {
    test(`${name}: ${label} is blocked without other context and fully masked`, () => {
      assert.ok(findCredentials(`echo ${value} >> .env`).includes(name));
      const plan = redactText(JSON.stringify({ message: { content: `key ${value} end` } }));
      assert.equal(plan.kinds[kind], 1);
      assert.ok(!plan.text.includes(value));
      assert.ok(!plan.text.includes(value.slice(-10)));
    });
  }

  test('bare prefixes and short look-alikes are left alone', () => {
    const text = 'keys start with AKIA, glpat-, hvs., xoxb- or sk-ant-; e.g. hvs.short and xoxb-123 and AKIA1234';
    assert.equal(collectSecrets(text).size, 0);
    assert.deepEqual(findCredentials(text), []);
  });
});
