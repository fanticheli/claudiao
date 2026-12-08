import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { execSync } from 'node:child_process';
import chalk from 'chalk';
import { CLAUDE_DIR, CLAUDE_AGENTS_DIR, CLAUDE_SKILLS_DIR, CLAUDE_COMMANDS_DIR, CLAUDE_MD, CONFIG_FILE, STABLE_GLOBAL_MD, STABLE_GLOBAL_MD_IMPORT, getExternalRepoPath, getAgentsSource, getGlobalMdSource } from '../lib/paths.js';
import { inspectGlobalMd, inspectStableCopy } from '../lib/global-md.js';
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
import { describeTelemetry } from './telemetry.js';

const CLAUDE_CODE_MANAGED_SKILL_DIRS = new Set(['synced']);

function hasInstalledRules(): boolean {
  return existsSync(RULES_DIR) && readdirSync(RULES_DIR).some((file) => file.endsWith('.md'));
}

export function doctor(): void {
  banner();
  heading('claudiao diagnostics');

  let issues = 0;

  // 1. Claude Code
  try {
    execSync('which claude', { stdio: 'pipe' });
    success('Claude Code installed');
  } catch (err) {
    // expected: Claude Code is a peer install
    warn('Claude Code not found in PATH');
    dim('Install it: npm install -g @anthropic-ai/claude-code');
    debug(`which claude failed: ${err instanceof Error ? err.message : String(err)}`);
    issues++;
  }

  // 2. ~/.claude/ exists
  if (existsSync(CLAUDE_DIR)) {
    success('~/.claude/ exists');
  } else {
    error('~/.claude/ does not exist');
    dim('Run: claudiao init');
    issues++;
  }

  // 3. CLAUDE.md global
  const globalMdSource = getGlobalMdSource();
  const globalMd = globalMdSource ? inspectGlobalMd(CLAUDE_MD, STABLE_GLOBAL_MD, globalMdSource) : null;
  if (globalMd === null || globalMd.kind === 'missing') {
    if (hasInstalledRules()) {
      success(`Global rules in ${RULES_DIR} (global CLAUDE.md not used)`);
    } else {
      warn('Global CLAUDE.md not installed');
      dim('Run: claudiao init');
      issues++;
    }
  } else if (globalMd.kind === 'legacy-symlink') {
    warn('Global CLAUDE.md is a link to the package template: your edits change the package and are lost on update');
    dim('Run: claudiao update (converts it into your own file that imports the template, with a .bak)');
    issues++;
  } else if (globalMd.kind === 'foreign-symlink') {
    if (isSymlinkBroken(CLAUDE_MD)) {
      error(`Global CLAUDE.md: broken symlink → ${getSymlinkTarget(CLAUDE_MD)}`);
      issues++;
    } else {
      dim(`Global CLAUDE.md is a link outside claudiao → ${getSymlinkTarget(CLAUDE_MD)}`);
    }
  } else if (globalMd.kind === 'no-import') {
    warn('Global CLAUDE.md does not import the claudiao template');
    dim('Run: claudiao init (offers to add the import line at the top)');
  } else if (!globalMd.resolves) {
    error(`Global CLAUDE.md imports a template that does not exist: ${globalMd.importPath}`);
    dim(`Run: claudiao update (points the import at ${STABLE_GLOBAL_MD_IMPORT})`);
    issues++;
  } else if (!globalMd.current) {
    warn(`Global CLAUDE.md imports the template outside the stable path, so it breaks when the Node version changes: ${globalMd.importPath}`);
    dim(`Run: claudiao update (points the import at ${STABLE_GLOBAL_MD_IMPORT})`);
    issues++;
  } else if (globalMdSource && inspectStableCopy(STABLE_GLOBAL_MD, globalMdSource) !== 'current') {
    warn(`${STABLE_GLOBAL_MD_IMPORT} differs from the package template`);
    dim('Run: claudiao update (refreshes the copy)');
    issues++;
  } else {
    success(`Global CLAUDE.md imports the template ${chalk.dim('→ ' + globalMd.importPath)}`);
  }

  // 4. Agents
  if (existsSync(CLAUDE_AGENTS_DIR)) {
    const agents = readdirSync(CLAUDE_AGENTS_DIR).filter(f => f.endsWith('.md'));
    let broken = 0;

    for (const agent of agents) {
      const agentPath = join(CLAUDE_AGENTS_DIR, agent);
      if (isSymlink(agentPath) && isSymlinkBroken(agentPath)) {
        error(`Agent ${agent}: broken symlink → ${getSymlinkTarget(agentPath)}`);
        broken++;
      }
    }

    if (broken === 0) {
      success(`${agents.length} agents installed, all OK`);
    } else {
      error(`${broken} agent(s) with a broken symlink`);
      dim('Run: claudiao init (to reinstall)');
      issues += broken;
    }
  } else {
    warn('No agents installed');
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
        error(`Skill ${skill.name}: broken symlink → ${getSymlinkTarget(skillPath)}`);
        broken++;
        continue;
      }

      const skillMd = join(skillPath, 'SKILL.md');
      if (!existsSync(skillMd)) {
        warn(`Skill ${skill.name}: SKILL.md missing`);
      }
    }

    if (broken === 0) {
      success(`${skills.length} skills installed, all OK`);
    } else {
      error(`${broken} skill(s) with a broken symlink`);
      issues += broken;
    }
  } else {
    warn('No skills installed');
    issues++;
  }

  // 6. Slash commands (optional — only checked when the dir exists)
  if (existsSync(CLAUDE_COMMANDS_DIR)) {
    const commands = readdirSync(CLAUDE_COMMANDS_DIR).filter(f => f.endsWith('.md'));
    let broken = 0;

    for (const cmd of commands) {
      const cmdPath = join(CLAUDE_COMMANDS_DIR, cmd);
      if (isSymlink(cmdPath) && isSymlinkBroken(cmdPath)) {
        error(`Command /${cmd.replace('.md', '')}: broken symlink → ${getSymlinkTarget(cmdPath)}`);
        broken++;
      }
    }

    if (commands.length === 0) {
      dim('No slash commands installed (optional).');
    } else if (broken === 0) {
      success(`${commands.length} slash commands installed, all OK`);
    } else {
      error(`${broken} command(s) with a broken symlink`);
      dim('Run: claudiao update --force (to relink)');
      issues += broken;
    }
  }

  // 7. Config file
  if (existsSync(CONFIG_FILE)) {
    success('Config claudiao OK');
  } else {
    warn('claudiao config not found (not required)');
  }

  // 8. Repo path
  const repoPath = getExternalRepoPath();
  if (repoPath) {
    success(`External agents/skills repo: ${chalk.dim(repoPath)}`);
  }

  const agentsSource = getAgentsSource();
  if (agentsSource) {
    success(`Agents source: ${chalk.dim(agentsSource)}`);
  } else {
    warn('No agents source found');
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
          error(`Agent ${result.name || agent}: ${errs.map((i) => i.message).join('; ')}`);
          issues++;
        } else if (hasWarnings(result)) {
          warnCount++;
          if (warnsShown < MAX_WARNINGS_SHOWN) {
            const warns = result.issues.filter((i) => i.severity === 'warn');
            warn(`Agent ${result.name}: ${warns.map((i) => i.message).join('; ')}`);
            warnsShown++;
          }
        }
      } catch (err) {
        // expected: gray-matter throws on malformed YAML; surface as error so
        // doctor still completes and counts it against the issue total
        error(`Agent ${agent}: failed to parse frontmatter (${err instanceof Error ? err.message : String(err)})`);
        issues++;
      }
    }

    if (errorCount === 0 && warnCount === 0) {
      success('Frontmatter of all agents OK');
    } else if (errorCount === 0) {
      if (warnCount > MAX_WARNINGS_SHOWN) {
        dim(`... and ${warnCount - MAX_WARNINGS_SHOWN} agent(s) more with warnings`);
      }
      warn(`${warnCount} agent(s) with frontmatter warnings (not blocking, but review them)`);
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
        error(`Skill ${skill.name}: failed to parse frontmatter (${err instanceof Error ? err.message : String(err)})`);
        issues++;
      }
    }

    if (errorCount === 0 && warnCount === 0) {
      success('Frontmatter of all skills OK');
    } else if (errorCount === 0) {
      if (warnCount > MAX_WARNINGS_SHOWN) {
        dim(`... and ${warnCount - MAX_WARNINGS_SHOWN} skill(s) more with warnings`);
      }
      warn(`${warnCount} skill(s) with frontmatter warnings`);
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
        error(`Command ${cmd}: failed to parse frontmatter (${err instanceof Error ? err.message : String(err)})`);
        issues++;
      }
    }

    if (commands.length > 0 && errorCount === 0 && warnCount === 0) {
      success('Frontmatter of all commands OK');
    } else if (commands.length > 0 && errorCount === 0) {
      if (warnCount > MAX_WARNINGS_SHOWN) {
        dim(`... and ${warnCount - MAX_WARNINGS_SHOWN} command(s) more with warnings`);
      }
      warn(`${warnCount} command(s) with frontmatter warnings`);
    }
  }

  // 12. Statusline
  const statuslineEntry = getInstalledStatusline();
  if (!statuslineEntry) {
    dim('Statusline not configured (optional).');
    dim('Install it with: claudiao statusline install');
  } else if (isClaudiaoStatusline(statuslineEntry.command)) {
    if (existsSync(STATUSLINE_DEST)) {
      success('claudiao statusline OK');
    } else {
      error(`Statusline registered in settings.json but the script does not exist at ${STATUSLINE_DEST}`);
      dim('Run: claudiao statusline install');
      issues++;
    }
  } else {
    dim(`Active statusline (not managed by claudiao): ${statuslineEntry.command}`);
  }

  // 13. Attribution
  const attributionState = getAttributionState(readSettings());
  if (attributionState === 'disabled') {
    success('Claude Code attribution disabled (no "Generated with" / "Co-Authored-By")');
  } else if (attributionState === 'partial') {
    warn('Claude Code attribution only partially disabled');
    dim('Run: claudiao attribution off');
  } else {
    dim('Claude Code attribution enabled (default). Disable it with: claudiao attribution off');
  }

  const telemetryState = describeTelemetry();
  if (telemetryState.label === 'on') {
    dim('Anonymous telemetry on. Turn it off with: claudiao telemetry off');
  } else if (telemetryState.label === 'blocked') {
    dim(`Anonymous telemetry blocked by ${telemetryState.blockedBy}`);
  } else {
    dim('Anonymous telemetry off. See what it would send with: claudiao telemetry show');
  }

  issues += printSetupReport();

  // Summary (bold colored header preserved via raw — dim/success/warn all
  // prefix content so we use raw to keep exact output)
  raw('');
  if (issues === 0) {
    raw(chalk.green.bold('  All good! No problems found.'));
  } else {
    raw(chalk.yellow.bold(`  ${issues} problem(s) found. See the suggestions above.`));
  }
  raw('');
}
