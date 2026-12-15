import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { catalogItems, checkCatalog, presetTokens, triggerReferences, type CatalogBudget } from '../catalog-budget.js';

const LONG = 'Does one thing well for the tests of the catalog budget. Use when the user asks for it.';

function write(path: string, text: string): void {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, text);
}

function agent(name: string, description = LONG): string {
  return `---\nname: ${name}\ndescription: ${description}\ntools: Read\nmodel: sonnet\n---\nbody`;
}

function budget(defaultTokens: number, allTokens: number, maxDescriptionChars = 200): CatalogBudget {
  return { presets: { default: { maxFixedTokens: defaultTokens }, all: { maxFixedTokens: allTokens } }, maxDescriptionChars };
}

describe('catalog budget', () => {
  let templates: string;

  beforeEach(() => {
    templates = mkdtempSync(join(tmpdir(), 'catalog-'));
    write(join(templates, 'global-CLAUDE.md'), '## 4. Skill Triggers\n\n| Moment | Skill/Agent |\n|---|---|\n| Migration | `/contract` |\n| PR | `independent-reviewer` |\n| Prioritizing | `/product-templates` (`product` module) |\n\n## 5. Delegation\n\n| A | `ghost-agent` |\n');
    write(join(templates, 'rules', 'code-standards.md'), 'x'.repeat(400));
    write(join(templates, 'rules', 'jira-slack-flow.md'), 'y'.repeat(800));
    write(join(templates, 'agents', 'independent-reviewer.md'), agent('independent-reviewer'));
    write(join(templates, 'agents', 'aws-specialist.md'), agent('aws-specialist'));
    write(join(templates, 'skills', 'contract', 'SKILL.md'), `---\nname: contract\ndescription: ${LONG}\n---\nbody`);
    write(join(templates, 'skills', 'product-templates', 'SKILL.md'), `---\nname: product-templates\ndescription: ${LONG}\n---\nbody`);
  });

  afterEach(() => rmSync(templates, { recursive: true, force: true }));

  it('assigns each item to its module and sums only the modules of each preset', () => {
    const items = catalogItems(templates);
    const modules = Object.fromEntries(items.map((item) => [item.name, item.module]));
    expect(modules).toMatchObject({ 'global-CLAUDE.md': 'core', 'code-standards.md': 'core', 'jira-slack-flow.md': 'jira-slack', 'independent-reviewer': 'core', 'aws-specialist': 'cloud-aws', 'product-templates': 'product' });
    const sum = (names: string[]) => items.filter((item) => names.includes(item.name)).reduce((total, item) => total + item.tokens, 0);
    expect(presetTokens(items, 'default')).toBe(sum(['global-CLAUDE.md', 'code-standards.md', 'independent-reviewer', 'contract']));
    expect(presetTokens(items, 'all')).toBe(items.reduce((total, item) => total + item.tokens, 0));
  });

  it('reads references only from the trigger table, accepting module names', () => {
    expect(triggerReferences('## 4. Skill Triggers\n\n| M | S |\n|---|---|\n| a | `/x` + `y` |\n\n## 5. Other\n| b | `z` |\n')).toEqual(['/x', 'y']);
    expect(checkCatalog(templates, budget(10_000, 10_000)).problems).toEqual([]);
  });

  it('reports a budget overrun, a long description, a broken reference and invalid frontmatter', () => {
    write(join(templates, 'agents', 'independent-reviewer.md'), agent('independent-reviewer', `${LONG} ${'z'.repeat(150)}`));
    write(join(templates, 'global-CLAUDE.md'), '## 4. Skill Triggers\n\n| Moment | Skill/Agent |\n|---|---|\n| Review | `/missing-skill` |\n');
    write(join(templates, 'commands', 'broken.md'), '---\nname: broken\n---\nbody');
    write(join(templates, 'agents', 'malformed.md'), `---\nname: [unclosed ${templates}\n---\nbody`);
    const { totals, problems } = checkCatalog(templates, budget(1, 10_000));
    expect(totals.default).toBeGreaterThan(1);
    expect(problems).toEqual(expect.arrayContaining([
      expect.stringMatching(/^preset default: ~\d+ fixed tokens, budget 1$/),
      expect.stringMatching(/^agent independent-reviewer: description has \d+ characters, limit 200$/),
      expect.stringContaining('cites `/missing-skill`'),
      expect.stringContaining('broken.md'),
      expect.stringContaining('malformed.md: '),
    ]));
    expect(problems).toHaveLength(5);
  });
});
