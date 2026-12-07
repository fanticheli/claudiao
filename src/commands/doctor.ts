import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { execSync } from 'node:child_process';
import chalk from 'chalk';
import { CLAUDE_DIR, CLAUDE_AGENTS_DIR, CLAUDE_SKILLS_DIR, CLAUDE_COMMANDS_DIR, CLAUDE_MD, CONFIG_FILE, getExternalRepoPath, getAgentsSource } from '../lib/paths.js';
import { RULES_DIR } from '../lib/rules.js';
import { isSymlink, getSymlinkTarget, isSymlinkBroken, resolveSymlinkTarget } from '../lib/symlinks.js';
import { banner, success, warn, error, heading, dim, raw, debug } from '../lib/format.js';
import {
  validateAgentFrontmatter,
  validateSkillFrontmatter,
  validateCommandFrontmatter,
  hasErrors,
  hasWarnings,
} from '../lib/validate-frontmatter.js';
import {
  STATUSLINE_DEST,
  isClaudiaoStatusline,
  getInstalledStatusline,
} from '../lib/statusline.js';
import { readSettings } from '../lib/hooks.js';
import { getAttributionState } from '../lib/attribution.js';
import { printSetupReport } from './doctor-setup.js';

const CLAUDE_CODE_MANAGED_SKILL_DIRS = new Set(['synced']);

function hasInstalledRules(): boolean {
  return existsSync(RULES_DIR) && readdirSync(RULES_DIR).some((file) => file.endsWith('.md'));
}

export function doctor(): void {
  banner();
  heading('Diagnostico do claudiao');

  let issues = 0;

  // 1. Claude Code
  try {
    execSync('which claude', { stdio: 'pipe' });
    success('Claude Code instalado');
  } catch (err) {
    // expected: Claude Code is a peer install
    warn('Claude Code nao encontrado no PATH');
    dim('Instale: npm install -g @anthropic-ai/claude-code');
    debug(`which claude failed: ${err instanceof Error ? err.message : String(err)}`);
    issues++;
  }

  // 2. ~/.claude/ exists
  if (existsSync(CLAUDE_DIR)) {
    success('~/.claude/ existe');
  } else {
    error('~/.claude/ nao existe');
    dim('Rode: claudiao init');
    issues++;
  }

  // 3. CLAUDE.md global
  if (existsSync(CLAUDE_MD)) {
    if (isSymlink(CLAUDE_MD)) {
      const rawTarget = getSymlinkTarget(CLAUDE_MD);
      if (!isSymlinkBroken(CLAUDE_MD)) {
        success(`CLAUDE.md global OK ${chalk.dim('→ ' + rawTarget)}`);
      } else {
        error(`CLAUDE.md global: symlink quebrado → ${rawTarget}`);
        issues++;
      }
    } else {
      warn('CLAUDE.md global existe mas nao e symlink (nao sera atualizado automaticamente)');
    }
  } else if (hasInstalledRules()) {
    success(`Regras globais em ${RULES_DIR} (CLAUDE.md global nao usado)`);
  } else {
    warn('CLAUDE.md global nao instalado');
    dim('Rode: claudiao init');
    issues++;
  }

  // 4. Agents
  if (existsSync(CLAUDE_AGENTS_DIR)) {
    const agents = readdirSync(CLAUDE_AGENTS_DIR).filter(f => f.endsWith('.md'));
    let broken = 0;

    for (const agent of agents) {
      const agentPath = join(CLAUDE_AGENTS_DIR, agent);
      if (isSymlink(agentPath) && isSymlinkBroken(agentPath)) {
        error(`Agente ${agent}: symlink quebrado → ${getSymlinkTarget(agentPath)}`);
        broken++;
      }
    }

    if (broken === 0) {
      success(`${agents.length} agentes instalados, todos OK`);
    } else {
      error(`${broken} agente(s) com symlink quebrado`);
      dim('Rode: claudiao init (para reinstalar)');
      issues += broken;
    }
  } else {
    warn('Nenhum agente instalado');
    issues++;
  }

  // 5. Skills
  if (existsSync(CLAUDE_SKILLS_DIR)) {
    const skills = readdirSync(CLAUDE_SKILLS_DIR, { withFileTypes: true })
      .filter(d => (d.isDirectory() || d.isSymbolicLink()) && !CLAUDE_CODE_MANAGED_SKILL_DIRS.has(d.name));
    let broken = 0;

    for (const skill of skills) {
      const skillPath = join(CLAUDE_SKILLS_DIR, skill.name);
      if (isSymlink(skillPath) && isSymlinkBroken(skillPath)) {
        error(`Skill ${skill.name}: symlink quebrado → ${getSymlinkTarget(skillPath)}`);
        broken++;
        continue;
      }

      const skillMd = join(skillPath, 'SKILL.md');
      if (!existsSync(skillMd)) {
        warn(`Skill ${skill.name}: falta SKILL.md`);
      }
    }

    if (broken === 0) {
      success(`${skills.length} skills instaladas, todas OK`);
    } else {
      error(`${broken} skill(s) com symlink quebrado`);
      issues += broken;
    }
  } else {
    warn('Nenhuma skill instalada');
    issues++;
  }

  // 6. Slash commands (optional — only checked when the dir exists)
  if (existsSync(CLAUDE_COMMANDS_DIR)) {
    const commands = readdirSync(CLAUDE_COMMANDS_DIR).filter(f => f.endsWith('.md'));
    let broken = 0;

    for (const cmd of commands) {
      const cmdPath = join(CLAUDE_COMMANDS_DIR, cmd);
      if (isSymlink(cmdPath) && isSymlinkBroken(cmdPath)) {
        error(`Command /${cmd.replace('.md', '')}: symlink quebrado → ${getSymlinkTarget(cmdPath)}`);
        broken++;
      }
    }

    if (commands.length === 0) {
      dim('Nenhum slash command instalado (opcional).');
    } else if (broken === 0) {
      success(`${commands.length} slash commands instalados, todos OK`);
    } else {
      error(`${broken} command(s) com symlink quebrado`);
      dim('Rode: claudiao update --force (para re-linkar)');
      issues += broken;
    }
  }

  // 7. Config file
  if (existsSync(CONFIG_FILE)) {
    success('Config claudiao OK');
  } else {
    warn('Config claudiao nao encontrado (nao e obrigatorio)');
  }

  // 8. Repo path
  const repoPath = getExternalRepoPath();
  if (repoPath) {
    success(`Repo externo de agentes/skills: ${chalk.dim(repoPath)}`);
  }

  const agentsSource = getAgentsSource();
  if (agentsSource) {
    success(`Fonte de agentes: ${chalk.dim(agentsSource)}`);
  } else {
    warn('Nenhuma fonte de agentes encontrada');
  }

  const MAX_WARNINGS_SHOWN = 3;

  // 9. Frontmatter validation (agents)
  if (existsSync(CLAUDE_AGENTS_DIR)) {
    const agents = readdirSync(CLAUDE_AGENTS_DIR).filter((f) => f.endsWith('.md'));
    let errorCount = 0;
    let warnCount = 0;
    let warnsShown = 0;

    for (const agent of agents) {
      const agentPath = join(CLAUDE_AGENTS_DIR, agent);
      const realPath = isSymlink(agentPath) ? resolveSymlinkTarget(agentPath) : agentPath;
      if (!realPath || !existsSync(realPath)) continue;

      try {
        const result = validateAgentFrontmatter(realPath);
        if (hasErrors(result)) {
          errorCount++;
          const errs = result.issues.filter((i) => i.severity === 'error');
          error(`Agente ${result.name || agent}: ${errs.map((i) => i.message).join('; ')}`);
          issues++;
        } else if (hasWarnings(result)) {
          warnCount++;
          if (warnsShown < MAX_WARNINGS_SHOWN) {
            const warns = result.issues.filter((i) => i.severity === 'warn');
            warn(`Agente ${result.name}: ${warns.map((i) => i.message).join('; ')}`);
            warnsShown++;
          }
        }
      } catch (err) {
        // expected: gray-matter throws on malformed YAML; surface as error so
        // doctor still completes and counts it against the issue total
        error(`Agente ${agent}: falha ao parsear frontmatter (${err instanceof Error ? err.message : String(err)})`);
        issues++;
      }
    }

    if (errorCount === 0 && warnCount === 0) {
      success('Frontmatter de todos os agentes OK');
    } else if (errorCount === 0) {
      if (warnCount > MAX_WARNINGS_SHOWN) {
        dim(`... e mais ${warnCount - MAX_WARNINGS_SHOWN} agente(s) com avisos`);
      }
      warn(`${warnCount} agente(s) com avisos de frontmatter (não bloqueia, mas revise)`);
    }
  }

  // 10. Frontmatter validation (skills)
  if (existsSync(CLAUDE_SKILLS_DIR)) {
    const skills = readdirSync(CLAUDE_SKILLS_DIR, { withFileTypes: true }).filter(
      (d) => (d.isDirectory() || d.isSymbolicLink()) && !CLAUDE_CODE_MANAGED_SKILL_DIRS.has(d.name),
    );
    let errorCount = 0;
    let warnCount = 0;
    let warnsShown = 0;

    for (const skill of skills) {
      const skillMd = join(CLAUDE_SKILLS_DIR, skill.name, 'SKILL.md');
      if (!existsSync(skillMd)) continue;

      try {
        const result = validateSkillFrontmatter(skillMd);
        if (hasErrors(result)) {
          errorCount++;
          const errs = result.issues.filter((i) => i.severity === 'error');
          error(`Skill /${result.name || skill.name}: ${errs.map((i) => i.message).join('; ')}`);
          issues++;
        } else if (hasWarnings(result)) {
          warnCount++;
          if (warnsShown < MAX_WARNINGS_SHOWN) {
            const warns = result.issues.filter((i) => i.severity === 'warn');
            warn(`Skill /${result.name}: ${warns.map((i) => i.message).join('; ')}`);
            warnsShown++;
          }
        }
      } catch (err) {
        // expected: gray-matter throws on malformed YAML; surface as error so
        // doctor still completes and counts it against the issue total
        error(`Skill ${skill.name}: falha ao parsear frontmatter (${err instanceof Error ? err.message : String(err)})`);
        issues++;
      }
    }

    if (errorCount === 0 && warnCount === 0) {
      success('Frontmatter de todas as skills OK');
    } else if (errorCount === 0) {
      if (warnCount > MAX_WARNINGS_SHOWN) {
        dim(`... e mais ${warnCount - MAX_WARNINGS_SHOWN} skill(s) com avisos`);
      }
      warn(`${warnCount} skill(s) com avisos de frontmatter`);
    }
  }

  // 11. Frontmatter validation (commands)
  if (existsSync(CLAUDE_COMMANDS_DIR)) {
    const commands = readdirSync(CLAUDE_COMMANDS_DIR).filter((f) => f.endsWith('.md'));
    let errorCount = 0;
    let warnCount = 0;
    let warnsShown = 0;

    for (const cmd of commands) {
      const cmdPath = join(CLAUDE_COMMANDS_DIR, cmd);
      const realPath = isSymlink(cmdPath) ? resolveSymlinkTarget(cmdPath) : cmdPath;
      if (!realPath || !existsSync(realPath)) continue;

      try {
        const result = validateCommandFrontmatter(realPath);
        if (hasErrors(result)) {
          errorCount++;
          const errs = result.issues.filter((i) => i.severity === 'error');
          error(`Command /${result.name || cmd.replace('.md', '')}: ${errs.map((i) => i.message).join('; ')}`);
          issues++;
        } else if (hasWarnings(result)) {
          warnCount++;
          if (warnsShown < MAX_WARNINGS_SHOWN) {
            const warns = result.issues.filter((i) => i.severity === 'warn');
            warn(`Command /${result.name}: ${warns.map((i) => i.message).join('; ')}`);
            warnsShown++;
          }
        }
      } catch (err) {
        // expected: gray-matter throws on malformed YAML; surface as error so
        // doctor still completes and counts it against the issue total
        error(`Command ${cmd}: falha ao parsear frontmatter (${err instanceof Error ? err.message : String(err)})`);
        issues++;
      }
    }

    if (commands.length > 0 && errorCount === 0 && warnCount === 0) {
      success('Frontmatter de todos os commands OK');
    } else if (commands.length > 0 && errorCount === 0) {
      if (warnCount > MAX_WARNINGS_SHOWN) {
        dim(`... e mais ${warnCount - MAX_WARNINGS_SHOWN} command(s) com avisos`);
      }
      warn(`${warnCount} command(s) com avisos de frontmatter`);
    }
  }

  // 12. Statusline
  const statuslineEntry = getInstalledStatusline();
  if (!statuslineEntry) {
    dim('Statusline nao configurada (opcional).');
    dim('Instale com: claudiao statusline install');
  } else if (isClaudiaoStatusline(statuslineEntry.command)) {
    if (existsSync(STATUSLINE_DEST)) {
      success('Statusline do claudiao OK');
    } else {
      error(`Statusline registrada em settings.json mas script nao existe em ${STATUSLINE_DEST}`);
      dim('Rode: claudiao statusline install');
      issues++;
    }
  } else {
    dim(`Statusline ativa (nao gerenciada pelo claudiao): ${statuslineEntry.command}`);
  }

  // 13. Attribution
  const attributionState = getAttributionState(readSettings());
  if (attributionState === 'disabled') {
    success('Atribuicao do Claude Code desativada (sem "Generated with" / "Co-Authored-By")');
  } else if (attributionState === 'partial') {
    warn('Atribuicao do Claude Code so parcialmente desativada');
    dim('Rode: claudiao attribution off');
  } else {
    dim('Atribuicao do Claude Code ativa (padrao). Desative com: claudiao attribution off');
  }

  issues += printSetupReport();

  // Summary (bold colored header preserved via raw — dim/success/warn all
  // prefix content so we use raw to keep exact output)
  raw('');
  if (issues === 0) {
    raw(chalk.green.bold('  Tudo certo! Nenhum problema encontrado.'));
  } else {
    raw(chalk.yellow.bold(`  ${issues} problema(s) encontrado(s). Veja as sugestoes acima.`));
  }
  raw('');
}
