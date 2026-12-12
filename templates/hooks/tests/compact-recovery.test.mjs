import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decide, SUMMARY_INSTRUCTIONS, RECOVERY_CONTEXT } from '../claudiao-compact-recovery.mjs';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), '..', 'claudiao-compact-recovery.mjs');

function run(payload) {
  return spawnSync('node', [HOOK], { input: typeof payload === 'string' ? payload : JSON.stringify(payload), encoding: 'utf-8' });
}

describe('compact recovery', () => {
  test('before compaction, prints plain instructions for the summary on both triggers', () => {
    for (const trigger of ['auto', 'manual']) {
      const output = run({ hook_event_name: 'PreCompact', trigger, custom_instructions: null });
      assert.equal(output.status, 0);
      assert.equal(output.stdout, SUMMARY_INSTRUCTIONS);
    }
  });

  test('after compaction, injects the re-read reminder as additional context', () => {
    const output = run({ hook_event_name: 'SessionStart', source: 'compact', session_id: 's', cwd: '/tmp' });
    assert.equal(output.status, 0);
    const parsed = JSON.parse(output.stdout);
    assert.equal(parsed.hookSpecificOutput.hookEventName, 'SessionStart');
    assert.equal(parsed.hookSpecificOutput.additionalContext, RECOVERY_CONTEXT);
  });

  test('stays silent on a session that did not come from a compaction', () => {
    for (const source of ['startup', 'resume', 'clear']) {
      assert.equal(decide({ hook_event_name: 'SessionStart', source }), null);
    }
  });

  test('ignores other events and garbage payloads', () => {
    assert.equal(decide({ hook_event_name: 'Stop' }), null);
    assert.equal(decide(null), null);
    const garbage = run('not json');
    assert.equal(garbage.status, 0);
    assert.equal(garbage.stdout, '');
  });
});
