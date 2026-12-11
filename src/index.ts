#!/usr/bin/env node

import { Command } from 'commander';
import { init } from './commands/init.js';
import { createAgent, createSkill } from './commands/create.js';
import { listAgents, listSkills, listCommands } from './commands/list.js';
import { doctor } from './commands/doctor.js';
import { printContextReport } from './commands/doctor-setup.js';
import { redactTranscripts } from './commands/redact.js';
import { removeAgent, removeSkill, removeCommand } from './commands/remove.js';
import { update } from './commands/update.js';
import { install } from './commands/install.js';
import { installPlugin } from './commands/install-plugin.js';
import { installHooks, uninstallHooks, listHooks } from './commands/hooks.js';
import { installStatusline, uninstallStatusline, listStatusline } from './commands/statusline.js';
import { installRulesCommand, listRulesCommand } from './commands/rules.js';
import { enableItem, listDisabled } from './commands/enable.js';
import { attributionOff, attributionOn, attributionStatus } from './commands/attribution.js';
import { telemetryOff, telemetryOn, telemetryShow, telemetryStatus } from './commands/telemetry.js';
import { securityExport } from './commands/security-export.js';
import { reportCommand } from './lib/telemetry.js';
import { getPackageVersion } from './lib/package-info.js';
import { MalformedSettingsError } from './lib/hooks.js';
import { setVerbose, setJsonMode, debug } from './lib/format.js';

const program = new Command();
let invokedCommand: string | null = null;

function commandPath(command: Command): string {
  const names: string[] = [];
  for (let current: Command | null = command; current?.parent; current = current.parent) {
    names.unshift(current.name());
  }
  return names.join(' ');
}

program
  .name('claudiao')
  .description('Take your Claude Code to the next level. Agents, skills, hooks and rules in one command.')
  .version(getPackageVersion())
  .option('-v, --verbose', 'Shows diagnostic logs ([debug]) to troubleshoot internal decisions')
  .hook('preAction', (thisCommand, actionCommand) => {
    invokedCommand = commandPath(actionCommand);
    const rootOpts = thisCommand.optsWithGlobals?.() ?? thisCommand.opts();
    if (rootOpts.verbose) {
      setVerbose(true);
      debug(`verbose mode ON (flag: --verbose)`);
    } else if (process.env.CLAUDIAO_DEBUG === '1' || process.env.CLAUDIAO_DEBUG === 'true') {
      debug(`verbose mode ON (env: CLAUDIAO_DEBUG=${process.env.CLAUDIAO_DEBUG})`);
    }
  });

// ============================================================
// init
// ============================================================
program
  .command('init')
  .description('Sets everything up: installs agents, skills, slash commands and the global CLAUDE.md')
  .option('--dry-run', 'Shows what would be done without doing it')
  .action(async (options: { dryRun?: boolean }) => {
    await init(options);
  });

// ============================================================
// create
// ============================================================
const create = program
  .command('create')
  .description('Creates a new agent or skill');

create
  .command('agent [description]')
  .description('Creates a new specialized agent from a description')
  .addHelpText('after', `
Exemplos:
  claudiao create agent
  claudiao create agent "Go specialist focused on microservices and gRPC"
  claudiao create agent "DevOps agent focused on Kubernetes and Helm charts"
  `)
  .action(async (description?: string) => {
    await createAgent(description);
  });

create
  .command('skill [description]')
  .description('Creates a new skill (slash command) with a template/checklist')
  .addHelpText('after', `
Exemplos:
  claudiao create skill
  claudiao create skill "Production deploy checklist"
  claudiao create skill "Incident postmortem template"
  `)
  .action(async (description?: string) => {
    await createSkill(description);
  });

// ============================================================
// list
// ============================================================
const list = program
  .command('list')
  .description('Lists installed agents or skills');

list
  .command('agents')
  .description('Lists all installed agents with description and category')
  .action(() => {
    listAgents();
  });

list
  .command('skills')
  .description('Lists all installed skills')
  .action(() => {
    listSkills();
  });

list
  .command('commands')
  .description('Lists all installed slash commands (~/.claude/commands/)')
  .action(() => {
    listCommands();
  });

// ============================================================
// install plugin
// ============================================================
program
  .command('install')
  .description('Installs the modules saved in .claudiao.json idempotently (see claudiao doctor for the list)')
  .argument('[legacyType]', 'Removed in v1.4.0: plugins are handled by `claude /plugin install`')
  .argument('[legacyName]', 'Removed in v1.4.0')
  .option('--modules <list>', 'Sets the active modules (CSV) and saves them to .claudiao.json')
  .option('--dry-run', 'Shows what would be done without doing it')
  .option('-y, --yes', 'Confirms turning on the redteam module without a prompt (required when not interactive)')
  .action(async (legacyType: string | undefined, _legacyName: string | undefined, options: { modules?: string; dryRun?: boolean; yes?: boolean }) => {
    if (legacyType) {
      installPlugin();
      return;
    }
    await install(options);
  });

// ============================================================
// remove
// ============================================================
const remove = program
  .command('remove')
  .description('Removes an agent or skill');

remove
  .command('agent <name>')
  .description('Removes an installed agent')
  .option('--dry-run', 'Shows what would be done without doing it')
  .action(async (name: string, options: { dryRun?: boolean }) => {
    await removeAgent(name, options);
  });

remove
  .command('skill <name>')
  .description('Removes an installed skill')
  .option('--dry-run', 'Shows what would be done without doing it')
  .action(async (name: string, options: { dryRun?: boolean }) => {
    await removeSkill(name, options);
  });

remove
  .command('command <name>')
  .description('Removes an installed slash command')
  .option('--dry-run', 'Shows what would be done without doing it')
  .action(async (name: string, options: { dryRun?: boolean }) => {
    await removeCommand(name, options);
  });

// ============================================================
// update
// ============================================================
program
  .command('update')
  .description('Updates the CLAUDE.md import, reports outdated hook and rule copies and relinks agents, skills and commands (git pull on an external repo)')
  .option('--force', 'Replaces outdated hook and rule copies (rules go to .bak first) and relinks everything, not only new items')
  .option('--dry-run', 'Shows what would be done without doing it')
  .action(async (options: { force?: boolean; dryRun?: boolean }) => {
    await update(options);
  });

// ============================================================
// doctor
// ============================================================
program
  .command('doctor')
  .description('Checks that everything is installed and working')
  .option('--context', 'Only the fixed context per session: tokens by group and the most expensive items')
  .option('--json', 'With --context, prints the report as JSON')
  .action((options: { context?: boolean; json?: boolean }) => {
    if (options.context) {
      if (options.json) setJsonMode(true);
      printContextReport(options.json === true);
      return;
    }
    doctor();
  });

program
  .command('redact')
  .description('Replaces secrets found in past session transcripts (~/.claude/projects) with [REDACTED]')
  .option('--dry-run', 'Shows how many secrets of each kind each transcript has, without printing them or changing anything')
  .option('--since <date>', 'Only transcripts changed on or after this date (YYYY-MM-DD)')
  .option('--project <path>', 'Only the transcripts of this project folder')
  .option('-y, --yes', 'Applies without asking for confirmation')
  .action(async (options: { dryRun?: boolean; since?: string; project?: string; yes?: boolean }) => {
    await redactTranscripts(options);
  });

const security = program
  .command('security')
  .description('Security report tooling (the /security command drives the audits and attacks)');

security
  .command('export')
  .description('Turns a structured findings file into a SARIF report and a markdown report')
  .requiredOption('--in <findings.json>', 'The structured findings file produced by a /security run')
  .option('--out <dir>', 'Where to write the reports (default: ~/.claudiao/security/<repo>/)')
  .action((options: { in: string; out?: string }) => {
    securityExport(options);
  });

// ============================================================
// hooks
// ============================================================
const hooks = program
  .command('hooks')
  .description('Manages the claudiao hooks that remind, validate or block at key moments');

hooks
  .command('install')
  .description('Installs claudiao hooks by category')
  .option('--only <categories>', 'Installs only specific categories (e.g. security,ui)')
  .option('--dry-run', 'Shows what would be done without doing it')
  .addHelpText('after', `
Exemplos:
  claudiao hooks install
  claudiao hooks install --only security,migration
  claudiao hooks install --dry-run
  `)
  .action(async (options: { only?: string; dryRun?: boolean }) => {
    await installHooks(options);
  });

hooks
  .command('uninstall')
  .description('Removes claudiao hooks from settings.json (keeps hooks from other sources)')
  .option('-y, --yes', 'Skips the interactive confirmation')
  .option('--only <categories>', 'Removes only specific categories (e.g. ui,migration)')
  .addHelpText('after', `
Exemplos:
  claudiao hooks uninstall
  claudiao hooks uninstall --only ui
  claudiao hooks uninstall --only ui,migration --yes
  `)
  .action(async (options: { yes?: boolean; only?: string }) => {
    await uninstallHooks(options);
  });

hooks
  .command('list')
  .description('Lists the claudiao hooks currently installed')
  .action(() => {
    listHooks();
  });

// ============================================================
// statusline
// ============================================================
const statusline = program
  .command('statusline')
  .description('Manages the claudiao statusline (context bar in the Claude Code footer)');

statusline
  .command('install')
  .description('Installs the context statusline (shows dir, branch, model, context %, cost)')
  .option('--force', 'Replaces an existing statusLine from another source without asking')
  .option('--dry-run', 'Shows what would be done without doing it')
  .action(async (options: { force?: boolean; dryRun?: boolean }) => {
    await installStatusline(options);
  });

statusline
  .command('uninstall')
  .description('Removes the claudiao statusline (keeps statusLines from other sources)')
  .option('-y, --yes', 'Skips the interactive confirmation')
  .action(async (options: { yes?: boolean }) => {
    await uninstallStatusline(options);
  });

statusline
  .command('list')
  .description('Shows the active statusLine and whether claudiao installed it')
  .action(() => {
    listStatusline();
  });

const enableCommand = program
  .command('enable')
  .description('Re-enables a disabled agent, skill or command and links it again');

for (const [type, label] of [['agent', 'agent'], ['skill', 'skill'], ['command', 'slash command']] as const) {
  enableCommand
    .command(`${type} <name>`)
    .description(`Re-enables a removed ${label}`)
    .option('--dry-run', 'Shows what would be done without doing it')
    .action((name: string, options: { dryRun?: boolean }) => {
      enableItem(type, name, options);
    });
}

enableCommand
  .command('list')
  .description('Lists what is disabled')
  .action(() => {
    listDisabled();
  });

const rules = program
  .command('rules')
  .description('Manages the global rules in ~/.claude/rules (loaded in every session)');

rules
  .command('install')
  .description('Installs the global rules that the claudiao-* hooks enforce')
  .option('--force', 'Overwrites an existing rule that was modified locally')
  .option('--dry-run', 'Shows what would be done without doing it')
  .action((options: { force?: boolean; dryRun?: boolean }) => {
    installRulesCommand(options);
  });

rules
  .command('list')
  .description('Shows which rules are installed and which differ from the template')
  .action(() => {
    listRulesCommand();
  });

// ============================================================
// attribution
// ============================================================
const attribution = program
  .command('attribution')
  .description('Turns Claude Code attribution (Generated with / Co-Authored-By) in commits and PRs on or off');

attribution
  .command('off')
  .description('Disables attribution in commits and PRs (settings.json)')
  .action(async () => {
    await attributionOff();
  });

attribution
  .command('on')
  .description('Restores the default Claude Code attribution')
  .action(async () => {
    await attributionOn();
  });

attribution
  .command('status')
  .description('Shows whether attribution is enabled or disabled')
  .action(() => {
    attributionStatus();
  });

const telemetry = program
  .command('telemetry')
  .description('Manages the anonymous, opt-in usage telemetry (see TELEMETRY.md)');

telemetry
  .command('on')
  .description('Shares anonymous usage stats (command name, version, modules, OS, Node major)')
  .action(() => {
    telemetryOn();
  });

telemetry
  .command('off')
  .description('Stops sending usage stats and deletes the install id')
  .action(() => {
    telemetryOff();
  });

telemetry
  .command('status')
  .description('Shows whether telemetry is on and what blocks it')
  .action(() => {
    telemetryStatus();
  });

telemetry
  .command('show')
  .description('Prints the exact payload that would be sent')
  .action(() => {
    telemetryShow();
  });

// ============================================================
// Parse
// ============================================================
try {
  await program.parseAsync();
  if (invokedCommand) {
    await reportCommand(invokedCommand, process.exitCode && process.exitCode !== 0 ? 'error' : 'ok');
  }
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  const prefix = err instanceof MalformedSettingsError ? 'Error' : 'Unexpected error';
  console.error(`\n  \x1b[31m✗\x1b[0m ${prefix}: ${message}\n`);
  if (invokedCommand) await reportCommand(invokedCommand, 'error');
  process.exit(1);
}
