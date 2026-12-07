import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import chalk from 'chalk';
import { CLAUDE_AGENTS_DIR, CLAUDE_SKILLS_DIR, CLAUDE_COMMANDS_DIR, PACKAGE_ROOT } from '../lib/paths.js';
import { parseAgentFile, parseSkillFile, parseCommandFile } from '../lib/frontmatter.js';
import { getInstallSource } from '../lib/symlinks.js';
import { banner, heading, table, info, raw, debug } from '../lib/format.js';

export function listAgents(): void {
  banner();
  heading('Installed agents');

  if (!existsSync(CLAUDE_AGENTS_DIR)) {
    info('No agents installed. Run `claudiao init` or `claudiao create agent`.');
    return;
  }

  const files = readdirSync(CLAUDE_AGENTS_DIR).filter(f => f.endsWith('.md'));

  if (files.length === 0) {
    info('No agents installed.');
    return;
  }

  const rows = files.map(file => {
    const filePath = join(CLAUDE_AGENTS_DIR, file);
    const source = getInstallSource(filePath, PACKAGE_ROOT);
    try {
      const meta = parseAgentFile(filePath);
      return {
        name: meta.name || file.replace('.md', ''),
        description: meta.description.slice(0, 70),
        category: meta.category || 'other',
        source,
        status: 'installed' as const,
      };
    } catch (err) {
      // expected: malformed frontmatter — doctor surfaces the real issue.
      // Keep the row visible so the user still sees the file exists.
      debug(`list parseAgentFile(${file}) failed: ${err instanceof Error ? err.message : String(err)}`);
      return {
        name: file.replace('.md', ''),
        description: chalk.dim('(error reading frontmatter)'),
        category: 'other',
        source,
        status: 'installed' as const,
      };
    }
  });

  // Dynamic grouping by category from frontmatter
  const CATEGORY_LABELS: Record<string, string> = {
    dev: 'Desenvolvimento',
    cloud: 'Cloud & Infra',
    quality: 'Qualidade & Seguranca',
    planning: 'Planejamento & Gestao',
  };

  const CATEGORY_ORDER = ['dev', 'cloud', 'quality', 'planning'];

  const grouped = new Map<string, typeof rows>();
  for (const row of rows) {
    const cat = row.category;
    if (!grouped.has(cat)) {
      grouped.set(cat, []);
    }
    grouped.get(cat)!.push(row);
  }

  // Ordered categories first, then any others alphabetically
  const orderedKeys = [
    ...CATEGORY_ORDER.filter(k => grouped.has(k)),
    ...[...grouped.keys()].filter(k => !CATEGORY_ORDER.includes(k)).sort(),
  ];

  for (const key of orderedKeys) {
    const catRows = grouped.get(key);
    if (catRows && catRows.length > 0) {
      const label = CATEGORY_LABELS[key] || key.charAt(0).toUpperCase() + key.slice(1);
      raw(`  ${chalk.bold(label)}`);
      table(catRows);
      raw('');
    }
  }

  info(`${files.length} agents installed in total`);
  raw('');
}

export function listSkills(): void {
  banner();
  heading('Installed skills');

  if (!existsSync(CLAUDE_SKILLS_DIR)) {
    info('No skills installed. Run `claudiao init` or `claudiao create skill`.');
    return;
  }

  const dirs = readdirSync(CLAUDE_SKILLS_DIR, { withFileTypes: true })
    .filter(d => d.isDirectory() || d.isSymbolicLink());

  if (dirs.length === 0) {
    info('No skills installed.');
    return;
  }

  const rows = dirs.map(d => {
    const skillDir = join(CLAUDE_SKILLS_DIR, d.name);
    const skillFile = join(skillDir, 'SKILL.md');
    const source = getInstallSource(skillDir, PACKAGE_ROOT);
    try {
      if (existsSync(skillFile)) {
        const meta = parseSkillFile(skillFile);
        return {
          name: '/' + (meta.name || d.name),
          description: meta.description.slice(0, 70),
          source,
        };
      }
    } catch (err) {
      // expected: malformed SKILL.md frontmatter — row still rendered
      // below with an empty description so the skill remains visible.
      debug(`list parseSkillFile(${skillFile}) failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    return {
      name: '/' + d.name,
      description: '',
      source,
    };
  });

  table(rows);
  raw('');
  info(`${dirs.length} skills installed. Use them by typing the command in Claude Code.`);
  raw('');
}

export function listCommands(): void {
  banner();
  heading('Installed slash commands');

  if (!existsSync(CLAUDE_COMMANDS_DIR)) {
    info('No slash commands installed. Run `claudiao init` or add commands/ to the external repo.');
    return;
  }

  const files = readdirSync(CLAUDE_COMMANDS_DIR).filter(f => f.endsWith('.md'));

  if (files.length === 0) {
    info('No slash commands installed.');
    return;
  }

  const rows = files.map(file => {
    const filePath = join(CLAUDE_COMMANDS_DIR, file);
    const source = getInstallSource(filePath, PACKAGE_ROOT);
    try {
      const meta = parseCommandFile(filePath);
      return {
        name: '/' + meta.name,
        description: meta.description.slice(0, 70),
        source,
      };
    } catch (err) {
      // expected: malformed frontmatter — doctor surfaces the real issue.
      // Keep the row visible so the user still sees the file exists.
      debug(`list parseCommandFile(${file}) failed: ${err instanceof Error ? err.message : String(err)}`);
      return {
        name: '/' + file.replace('.md', ''),
        description: chalk.dim('(error reading frontmatter)'),
        source,
      };
    }
  });

  table(rows);
  raw('');
  info(`${files.length} slash commands installed. Use them by typing the command in Claude Code.`);
  raw('');
}

