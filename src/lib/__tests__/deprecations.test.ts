import { describe, it, expect, afterEach } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deprecationMessage, deprecationsInUse, linkedDeprecatedSkills } from '../deprecations.js';

let root = '';

afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true });
});

describe('deprecated aliases', () => {
  it('reports the aws-docs module once, wherever it was named', () => {
    const found = deprecationsInUse({ modules: ['core', 'aws-docs', 'aws-docs', 42], skills: [] });
    expect(found).toEqual([{ kind: 'module', name: 'aws-docs', replacement: 'cloud-aws' }]);
    expect(deprecationMessage(found[0])).toBe('Module aws-docs is deprecated and will be removed in 3.0.0: use cloud-aws in .claudiao.json and --modules');
  });

  it('reports the fanti-flow-config skill only when it is in use', () => {
    expect(deprecationsInUse({ modules: ['core', 'cloud-aws'], skills: ['jira-slack-flow-config'] })).toEqual([]);
    const found = deprecationsInUse({ modules: [], skills: ['fanti-flow-config'] });
    expect(found).toEqual([{ kind: 'skill', name: 'fanti-flow-config', replacement: 'jira-slack-flow-config' }]);
    expect(deprecationMessage(found[0])).toContain('removed in 3.0.0: use /jira-slack-flow-config');
  });

  it('finds the deprecated skill among the installed links', () => {
    root = mkdtempSync(join(tmpdir(), 'claudiao-deprecations-'));
    expect(linkedDeprecatedSkills(root)).toEqual([]);
    mkdirSync(join(root, 'fanti-flow-config'));
    expect(linkedDeprecatedSkills(root)).toEqual(['fanti-flow-config']);
  });
});
