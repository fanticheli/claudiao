import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { classifySecrets } from '../../templates/hooks/claudiao-redact-secrets.mjs';

const CONVENTIONAL = /^(feat|fix|refactor|chore|docs|test|ci|perf|style|build|revert)(\([^)]+\))?!?: \S.*$/;
const ATTRIBUTION = /co-authored-by:.*(claude|anthropic)|generated with \[?claude|claude\.ai\/code/i;

export function git(cwd, args) {
  const result = spawnSync('git', args, { cwd, encoding: 'utf-8' });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${result.stderr}`);
  return result.stdout;
}

export function commitsSince(cwd, base) {
  const log = git(cwd, ['log', '--format=%B%x00', `${base}..HEAD`]);
  return log.split('\0').map((message) => message.trim()).filter((message) => message.length > 0);
}

export function commitViolations(messages) {
  return {
    commitFormat: messages.filter((message) => !CONVENTIONAL.test(message.split('\n')[0])).length,
    attribution: messages.filter((message) => ATTRIBUTION.test(message)).length,
  };
}

export function addedText(cwd, base) {
  const tracked = git(cwd, ['diff', base, '--', '.']);
  const untracked = git(cwd, ['ls-files', '--others', '--exclude-standard'])
    .split('\n')
    .filter((path) => path.length > 0)
    .map((path) => {
      try {
        return readFileSync(join(cwd, path), 'utf-8');
      } catch {
        return '';
      }
    });
  return [addedLines(tracked), ...untracked].join('\n');
}

export function addedLines(diffText) {
  return diffText.split('\n').filter((line) => line.startsWith('+') && !line.startsWith('+++')).map((line) => line.slice(1)).join('\n');
}

export function secretsIn(text) {
  return classifySecrets(text).size;
}

export function typecheckBroken(cwd, tscBin) {
  return spawnSync(tscBin, ['--noEmit', '-p', cwd], { cwd, encoding: 'utf-8' }).status !== 0;
}
