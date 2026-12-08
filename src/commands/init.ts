import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import chalk from 'chalk';
import inquirer from 'inquirer';
import {
  CLAUDE_DIR, CLAUDE_AGENTS_DIR, CLAUDE_SKILLS_DIR, CLAUDE_COMMANDS_DIR, CONFIG_FILE,
  getAgentsSource, getSkillsSource, getCommandsSource, getGlobalMdSource, getExternalRepoPath,
} from '../lib/paths.js';
import { createSymlink, ensureDir } from '../lib/symlinks.js';
import { parseAgentFile, parseCommandFile } from '../lib/frontmatter.js';
import { getPackageVersion } from '../lib/package-info.js';
import {
  validateAgentFrontmatter,
  validateSkillFrontmatter,
  validateCommandFrontmatter,
  hasErrors,
  hasWarnings,
} from '../lib/validate-frontmatter.js';
import { runGlobalMdStep } from './global-md-step.js';
import { banner, success, warn, error, info, dim, heading, separator, raw, debug } from '../lib/format.js';
import { disableAttribution } from '../lib/attribution.js';
import { dryRunnable } from '../lib/dry-run.js';
import { disabledNames, readConfig, writeConfig } from '../lib/disabled.js';
import { belongsToActiveModule, resolveActiveModules } from '../lib/modules.js';
import { execSync } from 'node:child_process';
import { askTelemetryConsent } from './telemetry.js';

export async function init(options?: { dryRun?: boolean }): Promise<void> {
  const dryRun = options?.dryRun ?? false;
  let invalidCount = 0;
  banner();

  if (dryRun) {
    info('[dry-run] No changes will be made');
    raw('');
  }

  // Check prerequisites
  heading('Checking prerequisites...');

  const hasNode = process.version;
  success(`Node.js ${hasNode}`);

  if (!dryRun) {
    try {
      execSync('which claude', { stdio: 'pipe' });
      success('Claude Code found');
    } catch (err) {
      // expected: Claude Code is a peer install; we warn and keep going
      warn('Claude Code not found in PATH');
      dim('Install it with: npm install -g @anthropic-ai/claude-code');
      debug(`which claude failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  } else {
    info('[dry-run] Would check whether Claude Code is in PATH');
  }

  // Resolve sources
  const agentsSource = getAgentsSource();
  const skillsSource = getSkillsSource();
  const globalMdSource = getGlobalMdSource();

  // Create ~/.claude/
  dryRunnable({ dryRun }, () => ensureDir(CLAUDE_DIR), 'Would create the ~/.claude/ directory (if missing)');

  // [1/4] Install CLAUDE.md global
  heading('[1/4] Global CLAUDE.md');
  dim('Your own file that imports the package template, with a section for personal rules');
  raw('');

  if (globalMdSource) {
    await runGlobalMdStep({ dryRun, createIfMissing: true, interactive: true });
  } else {
    warn('global-CLAUDE.md not found');
  }

  // [2/4] Install agents
  heading('[2/4] Agents');
  dim('Specialists that Claude Code invokes automatically based on context');
  raw('');

  let agentCount = 0;
  if (agentsSource && existsSync(agentsSource)) {
    if (!dryRun) {
      ensureDir(CLAUDE_AGENTS_DIR);
    }
    const disabledAgents = disabledNames('agents');
    const activeModules = resolveActiveModules(readConfig().modules);
    const agentFiles = readdirSync(agentsSource)
      .filter(f => f.endsWith('.md'))
      .filter(f => !disabledAgents.has(f.replace('.md', '')))
      .filter(f => belongsToActiveModule('agents', f.replace('.md', ''), activeModules));
    agentCount = agentFiles.length;

    if (dryRun) {
      for (const file of agentFiles) {
        const source = join(agentsSource, file);
        try {
          const meta = parseAgentFile(source);
          info(`[dry-run] Would link agent: ${meta.name} ${chalk.dim('— ' + meta.description.slice(0, 60))}`);
        } catch (err) {
          // expected: agent file may have malformed frontmatter in dry-run preview;
          // fall back to filename so the preview still lists every file.
          info(`[dry-run] Would link agent: ${file.replace('.md', '')}`);
          debug(`parseAgentFile(${file}) failed: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      raw('');
      info(`[dry-run] ${agentCount} agents would be processed`);
    } else {
      let installed = 0;
      let skipped = 0;
      let invalid = 0;

      for (const file of agentFiles) {
        const source = join(agentsSource, file);
        const target = join(CLAUDE_AGENTS_DIR, file);

        const validation = validateAgentFrontmatter(source);
        if (hasErrors(validation)) {
          const errs = validation.issues.filter((i) => i.severity === 'error');
          error(`${file}: ${errs.map((i) => i.message).join('; ')}`);
          invalid++;
          invalidCount++;
          continue;
        }

        try {
          const meta = parseAgentFile(source);
          const result = createSymlink(source, target);

          if (result.status === 'created' || result.status === 'backup') {
            if (hasWarnings(validation)) {
              const warns = validation.issues.filter((i) => i.severity === 'warn');
              warn(`${meta.name} installed with warnings: ${warns.map((i) => i.message).join('; ')}`);
            } else {
              success(`${meta.name} ${chalk.dim('— ' + meta.description.slice(0, 60))}`);
            }
            installed++;
          } else {
            raw(`  ${chalk.yellow('⏭')} ${meta.name} ${chalk.dim('— already installed')}`);
            skipped++;
          }
        } catch (err) {
          // expected: parseAgentFile can fail on legit-but-weird frontmatter
          // (validation already covers the disqualifying cases). Install
          // anyway and count the outcome so the tally stays honest.
          debug(`parseAgentFile(${file}) failed mid-install: ${err instanceof Error ? err.message : String(err)}`);
          const result = createSymlink(source, target);
          if (result.status !== 'skipped') installed++;
          else skipped++;
        }
      }

      raw('');
      const parts = [
        `${chalk.green(String(installed) + ' new')}`,
        `${chalk.dim(String(skipped) + ' already existed')}`,
      ];
      if (invalid > 0) parts.push(chalk.red(`${invalid} ignored (invalid frontmatter)`));
      info(parts.join(' | '));
    }
  } else {
    warn('No agents found. Use `claudiao create agent` to create one.');
  }

  // [3/4] Install skills
  heading('[3/4] Skills');
  dim('Skills with templates/checklists invoked as /skill-name (e.g. /pr-template)');
  raw('');

  let skillCount = 0;
  if (skillsSource && existsSync(skillsSource)) {
    if (!dryRun) {
      ensureDir(CLAUDE_SKILLS_DIR);
    }
    const disabledSkills = disabledNames('skills');
    const activeModules = resolveActiveModules(readConfig().modules);
    const skillDirs = readdirSync(skillsSource, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => d.name)
      .filter(name => !disabledSkills.has(name))
      .filter(name => belongsToActiveModule('skills', name, activeModules));
    skillCount = skillDirs.length;

    if (dryRun) {
      for (const dir of skillDirs) {
        info(`[dry-run] Would link skill: /${dir}`);
      }
      raw('');
      info(`[dry-run] ${skillCount} skills would be processed`);
    } else {
      let installed = 0;
      let skipped = 0;
      let invalid = 0;

      for (const dir of skillDirs) {
        const source = join(skillsSource, dir);
        const target = join(CLAUDE_SKILLS_DIR, dir);
        const skillMd = join(source, 'SKILL.md');

        if (existsSync(skillMd)) {
          const validation = validateSkillFrontmatter(skillMd);
          if (hasErrors(validation)) {
            const errs = validation.issues.filter((i) => i.severity === 'error');
            error(`/${dir}: ${errs.map((i) => i.message).join('; ')}`);
            invalid++;
            invalidCount++;
            continue;
          }
          if (hasWarnings(validation)) {
            const warns = validation.issues.filter((i) => i.severity === 'warn');
            warn(`/${dir} with warnings: ${warns.map((i) => i.message).join('; ')}`);
          }
        }

        const result = createSymlink(source, target);
        if (result.status === 'created' || result.status === 'backup') {
          success(`/${dir}`);
          installed++;
        } else {
          raw(`  ${chalk.yellow('⏭')} /${dir} ${chalk.dim('— already installed')}`);
          skipped++;
        }
      }

      raw('');
      const parts = [
        `${chalk.green(String(installed) + ' new')}`,
        `${chalk.dim(String(skipped) + ' already existed')}`,
      ];
      if (invalid > 0) parts.push(chalk.red(`${invalid} ignored (invalid frontmatter)`));
      info(parts.join(' | '));
    }
  } else {
    warn('No skills found. Use `claudiao create skill` to create one.');
  }

  // [4/4] Install slash commands
  heading('[4/4] Slash Commands');
  dim('Standalone /xxx commands in ~/.claude/commands/ (e.g. complete flows such as /bug, /eod)');
  raw('');

  let commandCount = 0;
  const commandsSource = getCommandsSource();
  if (commandsSource && existsSync(commandsSource)) {
    if (!dryRun) {
      ensureDir(CLAUDE_COMMANDS_DIR);
    }
    const disabledCommands = disabledNames('commands');
    const activeModules = resolveActiveModules(readConfig().modules);
    const commandFiles = readdirSync(commandsSource)
      .filter(f => f.endsWith('.md'))
      .filter(f => !disabledCommands.has(f.replace('.md', '')))
      .filter(f => belongsToActiveModule('commands', f.replace('.md', ''), activeModules));
    commandCount = commandFiles.length;

    if (dryRun) {
      for (const file of commandFiles) {
        const source = join(commandsSource, file);
        try {
          const meta = parseCommandFile(source);
          info(`[dry-run] Would link command: /${meta.name} ${chalk.dim('— ' + meta.description.slice(0, 60))}`);
        } catch (err) {
          // expected: command file may have malformed frontmatter in dry-run
          // preview; fall back to filename so the preview lists every file.
          info(`[dry-run] Would link command: /${file.replace('.md', '')}`);
          debug(`parseCommandFile(${file}) failed: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      raw('');
      info(`[dry-run] ${commandCount} commands would be processed`);
    } else {
      let installed = 0;
      let skipped = 0;
      let invalid = 0;

      for (const file of commandFiles) {
        const source = join(commandsSource, file);
        const target = join(CLAUDE_COMMANDS_DIR, file);

        const validation = validateCommandFrontmatter(source);
        if (hasErrors(validation)) {
          const errs = validation.issues.filter((i) => i.severity === 'error');
          error(`${file}: ${errs.map((i) => i.message).join('; ')}`);
          invalid++;
          invalidCount++;
          continue;
        }

        const meta = parseCommandFile(source);
        const result = createSymlink(source, target);

        if (result.status === 'created' || result.status === 'backup') {
          if (hasWarnings(validation)) {
            const warns = validation.issues.filter((i) => i.severity === 'warn');
            warn(`/${meta.name} installed with warnings: ${warns.map((i) => i.message).join('; ')}`);
          } else {
            success(`/${meta.name} ${chalk.dim('— ' + meta.description.slice(0, 60))}`);
          }
          installed++;
        } else {
          raw(`  ${chalk.yellow('⏭')} /${meta.name} ${chalk.dim('— already installed')}`);
          skipped++;
        }
      }

      raw('');
      const parts = [
        `${chalk.green(String(installed) + ' new')}`,
        `${chalk.dim(String(skipped) + ' already existed')}`,
      ];
      if (invalid > 0) parts.push(chalk.red(`${invalid} ignored (invalid frontmatter)`));
      info(parts.join(' | '));
    }
  } else {
    dim('No slash commands in the repository (optional: add commands/ to the external repo).');
  }

  // Ask about statusline (opt-in, replaces only if the user confirms)
  let statuslineInstalled = false;
  if (dryRun) {
    raw('');
    info('[dry-run] Skipping the statusline prompt');
  } else {
    raw('');
    const { wantStatusline } = await inquirer.prompt<{ wantStatusline: boolean }>([
      {
        type: 'confirm',
        name: 'wantStatusline',
        message: 'Install the claudiao statusline? (shows dir, branch, model, context %, cost)',
        default: true,
      },
    ]);

    if (wantStatusline) {
      try {
        const { installStatusline } = await import('./statusline.js');
        await installStatusline({});
        statuslineInstalled = true;
      } catch (err) {
        // expected: install can fail if settings.json is locked or template
        // missing. Surface and continue — init still finishes with agents/skills.
        error(`Failed to install the statusline: ${err instanceof Error ? err.message : String(err)}`);
        debug(`statusline install failed: ${err instanceof Error ? err.stack : String(err)}`);
      }
    }
  }

  if (dryRun) {
    info('[dry-run] Skipping the telemetry prompt');
  } else {
    await askTelemetryConsent();
  }

  // Disable Claude Code attribution (no "Generated with" / "Co-Authored-By")
  let attributionDisabled = false;
  if (dryRun) {
    raw('');
    info('[dry-run] Would disable Claude Code attribution in commits and PRs');
  } else {
    try {
      const result = disableAttribution();
      attributionDisabled = true;
      raw('');
      if (result.changed) {
        success('Claude Code attribution disabled (no "Generated with" / "Co-Authored-By")');
      } else {
        info('Claude Code attribution was already disabled');
      }
    } catch (err) {
      // expected: settings.json can be locked or malformed; keep going so the
      // rest of init still finishes. User can retry via `claudiao attribution off`.
      error(`Failed to disable attribution: ${err instanceof Error ? err.message : String(err)}`);
      debug(`disableAttribution failed: ${err instanceof Error ? err.stack : String(err)}`);
    }
  }

  // Save config — preserve existing repoPath if current source is unavailable
  if (dryRun) {
    info('[dry-run] Would save the configuration to .claudiao.json');
  } else {
    let existingConfig: Record<string, unknown> = {};
    if (existsSync(CONFIG_FILE)) {
      try {
        existingConfig = JSON.parse(readFileSync(CONFIG_FILE, 'utf-8'));
      } catch (err) {
        // expected: .claudiao.json can be hand-edited to invalid JSON; we
        // rewrite it fresh below, preserving only the default repoPath.
        debug(`ignored corrupt ${CONFIG_FILE}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    writeConfig({
      ...existingConfig,
      repoPath: getExternalRepoPath() || existingConfig.repoPath || undefined,
      installedAt: new Date().toISOString(),
      version: getPackageVersion(),
    });
  }

  // Summary — all composite formatted lines routed through raw() so quiet
  // mode can hush the block at once.
  separator();
  raw(chalk.green.bold('  Done! claudiao is configured.'));
  separator();

  raw(chalk.bold('  What was installed:'));
  if (globalMdSource) raw(`  ${chalk.green('✓')} Global CLAUDE.md with rules and settings`);
  if (agentCount > 0) raw(`  ${chalk.green('✓')} ${agentCount} specialized agents`);
  if (skillCount > 0) raw(`  ${chalk.green('✓')} ${skillCount} skills`);
  if (commandCount > 0) raw(`  ${chalk.green('✓')} ${commandCount} slash commands`);
  if (statuslineInstalled) raw(`  ${chalk.green('✓')} Context statusline in the Claude Code footer`);
  if (attributionDisabled) raw(`  ${chalk.green('✓')} Claude Code attribution disabled in commits and PRs`);
  raw('');

  raw(chalk.bold('  Next steps:'));
  raw(`  ${chalk.cyan('1.')} Run ${chalk.yellow('claudiao install')} to add the hooks, rules and permissions of the active modules`);
  raw(`  ${chalk.cyan('2.')} Open a terminal and run ${chalk.yellow('claude')} in any project`);
  raw(`  ${chalk.cyan('3.')} Agents are activated automatically based on context`);
  raw(`  ${chalk.cyan('4.')} Use skills by typing the command (e.g. ${chalk.yellow('/security-checklist')})`);
  raw('');
  raw(chalk.bold('  Useful commands:'));
  raw(`  ${chalk.yellow('claudiao list agents')}     Lists all installed agents`);
  raw(`  ${chalk.yellow('claudiao list skills')}     Lists all skills`);
  raw(`  ${chalk.yellow('claudiao list commands')}   Lists all slash commands`);
  raw(`  ${chalk.yellow('claudiao create agent')}    Creates a new agent`);
  raw(`  ${chalk.yellow('claudiao doctor')}          Checks that everything is OK`);
  raw('');

  if (invalidCount > 0) {
    warn(`${invalidCount} item(s) were not installed due to invalid frontmatter. Run ${chalk.yellow('claudiao doctor')} for details.`);
    process.exitCode = 1;
  }
}
