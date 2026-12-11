import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HOOK_CATEGORIES } from '../hooks.js';
import { MODULES } from '../modules.js';
import { PACKAGE_ROOT } from '../paths.js';
import { CATALOG_END, CATALOG_START, catalogCounts, renderCatalogBlock, syncReadme } from '../readme-catalog.js';

const DESCRIPTION = 'Does one thing well for the README catalog tests. Use when the user asks for it.';

function write(path: string, text: string): void {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, text);
}

describe('catalogCounts', () => {
  let templates: string;

  beforeEach(() => {
    templates = mkdtempSync(join(tmpdir(), 'claudiao-readme-'));
  });

  afterEach(() => {
    rmSync(templates, { recursive: true, force: true });
  });

  it('counts templates and takes hooks and modules from their registries', () => {
    write(join(templates, 'agents', 'first.md'), `---\nname: first\ndescription: ${DESCRIPTION}\ntools: Read\n---\nBody\n`);
    write(join(templates, 'agents', 'second.md'), `---\nname: second\ndescription: ${DESCRIPTION}\ntools: Read\n---\nBody\n`);
    write(join(templates, 'skills', 'tool', 'SKILL.md'), `---\nname: tool\ndescription: ${DESCRIPTION}\n---\nBody\n`);
    write(join(templates, 'commands', 'run.md'), `---\ndescription: ${DESCRIPTION}\n---\nBody\n`);
    write(join(templates, 'rules', 'style.md'), '# Style\n');

    expect(catalogCounts(templates)).toEqual({ agents: 2, skills: 1, commands: 1, hooks: HOOK_CATEGORIES.length, modules: MODULES.length });
  });
});

describe('renderCatalogBlock', () => {
  it('renders every count in one line', () => {
    expect(renderCatalogBlock({ agents: 3, skills: 2, commands: 1, hooks: 4, modules: 5 })).toBe(
      'The package ships 3 agents, 2 skills, 1 slash commands and 4 hooks, organized into 5 modules you can turn on and off.',
    );
  });
});

describe('syncReadme', () => {
  const readme = `# Title\n\n${CATALOG_START}\nold counts\n${CATALOG_END}\n\nRest\n`;

  it('replaces only the content between the markers', () => {
    expect(syncReadme(readme, 'new counts')).toBe(`# Title\n\n${CATALOG_START}\nnew counts\n${CATALOG_END}\n\nRest\n`);
  });

  it('is idempotent, so an up-to-date README does not diverge', () => {
    const synced = syncReadme(readme, 'new counts');
    expect(syncReadme(synced, 'new counts')).toBe(synced);
  });

  it('detects divergence when the counts change', () => {
    const synced = syncReadme(readme, 'new counts');
    expect(syncReadme(synced, 'other counts')).not.toBe(synced);
  });

  it('fails when the markers are missing or out of order', () => {
    expect(() => syncReadme('# Title\n', 'counts')).toThrow(CATALOG_START);
    expect(() => syncReadme(`${CATALOG_END}\n${CATALOG_START}\n`, 'counts')).toThrow(CATALOG_START);
  });
});

describe('README', () => {
  const current = readFileSync(join(PACKAGE_ROOT, 'README.md'), 'utf-8');

  it('has the catalog block generated from templates/', () => {
    expect(syncReadme(current, renderCatalogBlock(catalogCounts(join(PACKAGE_ROOT, 'templates'))))).toBe(current);
  });

  it('has no relative links, which break on the npm page', () => {
    expect([...current.matchAll(/\]\((?!https?:|#|mailto:)([^)]+)\)/g)].map((match) => match[1])).toEqual([]);
  });
});
