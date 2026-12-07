#!/usr/bin/env node

import { Command } from 'commander';
import { init } from './commands/init.js';
import { createAgent, createSkill } from './commands/create.js';
import { listAgents, listSkills, listCommands } from './commands/list.js';
import { doctor } from './commands/doctor.js';
import { removeAgent, removeSkill, removeCommand } from './commands/remove.js';
import { update } from './commands/update.js';
import { install } from './commands/install.js';
import { installPlugin } from './commands/install-plugin.js';
import { installHooks, uninstallHooks, listHooks } from './commands/hooks.js';
import { installStatusline, uninstallStatusline, listStatusline } from './commands/statusline.js';
import { installRulesCommand, listRulesCommand } from './commands/rules.js';
import { enableItem, listDisabled } from './commands/enable.js';
import { attributionOff, attributionOn, attributionStatus } from './commands/attribution.js';
import { getPackageVersion } from './lib/package-info.js';
import { MalformedSettingsError } from './lib/hooks.js';
import { setVerbose, debug } from './lib/format.js';

const program = new Command();

program
  .name('claudiao')
  .description('Seu Claude Code no próximo nível. Agentes, skills e plugins em um comando.')
  .version(getPackageVersion())
  .option('-v, --verbose', 'Mostra logs de diagnóstico ([debug]) pra depurar decisões internas')
  .hook('preAction', (thisCommand) => {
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
  .description('Configura tudo: instala agentes, skills, slash commands e CLAUDE.md global')
  .option('--dry-run', 'Mostra o que seria feito sem executar')
  .action(async (options: { dryRun?: boolean }) => {
    await init(options);
  });

// ============================================================
// create
// ============================================================
const create = program
  .command('create')
  .description('Cria um novo agente ou skill');

create
  .command('agent [description]')
  .description('Cria um novo agente especializado a partir de uma descricao')
  .addHelpText('after', `
Exemplos:
  claudiao create agent
  claudiao create agent "Especialista em Go com foco em microservices e gRPC"
  claudiao create agent "Agente de DevOps focado em Kubernetes e Helm charts"
  `)
  .action(async (description?: string) => {
    await createAgent(description);
  });

create
  .command('skill [description]')
  .description('Cria uma nova skill (slash command) com template/checklist')
  .addHelpText('after', `
Exemplos:
  claudiao create skill
  claudiao create skill "Checklist de deploy para producao"
  claudiao create skill "Template de postmortem de incidente"
  `)
  .action(async (description?: string) => {
    await createSkill(description);
  });

// ============================================================
// list
// ============================================================
const list = program
  .command('list')
  .description('Lista agentes ou skills instalados');

list
  .command('agents')
  .description('Lista todos os agentes instalados com descricao e categoria')
  .action(() => {
    listAgents();
  });

list
  .command('skills')
  .description('Lista todas as skills instaladas')
  .action(() => {
    listSkills();
  });

list
  .command('commands')
  .description('Lista todos os slash commands instalados (~/.claude/commands/)')
  .action(() => {
    listCommands();
  });

// ============================================================
// install plugin
// ============================================================
program
  .command('install')
  .description('Instala os módulos do .claudiao.json (core, quality, security, jira-slack, db-wrapper, aws-docs) de forma idempotente')
  .argument('[legacyType]', 'Removido na v1.4.0: plugins ficam com `claude /plugin install`')
  .argument('[legacyName]', 'Removido na v1.4.0')
  .option('--modules <lista>', 'Define os módulos ativos (CSV) e grava no .claudiao.json')
  .option('--dry-run', 'Mostra o que seria feito sem executar')
  .action(async (legacyType: string | undefined, _legacyName: string | undefined, options: { modules?: string; dryRun?: boolean }) => {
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
  .description('Remove um agente ou skill');

remove
  .command('agent <name>')
  .description('Remove um agente instalado')
  .option('--dry-run', 'Mostra o que seria feito sem executar')
  .action(async (name: string, options: { dryRun?: boolean }) => {
    await removeAgent(name, options);
  });

remove
  .command('skill <name>')
  .description('Remove uma skill instalada')
  .option('--dry-run', 'Mostra o que seria feito sem executar')
  .action(async (name: string, options: { dryRun?: boolean }) => {
    await removeSkill(name, options);
  });

remove
  .command('command <name>')
  .description('Remove um slash command instalado')
  .option('--dry-run', 'Mostra o que seria feito sem executar')
  .action(async (name: string, options: { dryRun?: boolean }) => {
    await removeCommand(name, options);
  });

// ============================================================
// update
// ============================================================
program
  .command('update')
  .description('Atualiza agentes e skills do repositorio (git pull + relink)')
  .option('--force', 'Re-linka todos os agentes e skills, nao apenas novos')
  .option('--dry-run', 'Mostra o que seria feito sem executar')
  .action((options: { force?: boolean; dryRun?: boolean }) => {
    update(options);
  });

// ============================================================
// doctor
// ============================================================
program
  .command('doctor')
  .description('Verifica se tudo esta instalado e funcionando corretamente')
  .action(() => {
    doctor();
  });

// ============================================================
// hooks
// ============================================================
const hooks = program
  .command('hooks')
  .description('Gerencia hooks do claudiao que lembram skills em momentos criticos');

hooks
  .command('install')
  .description('Instala hooks que lembram /security-checklist, /ui-review-checklist, etc')
  .option('--only <categories>', 'Instala apenas categorias especificas (ex: security,ui)')
  .option('--dry-run', 'Mostra o que seria feito sem executar')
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
  .description('Remove hooks do claudiao de settings.json (preserva hooks de outros plugins)')
  .option('-y, --yes', 'Pula confirmacao interativa')
  .option('--only <categories>', 'Remove apenas categorias especificas (ex: ui,migration)')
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
  .description('Lista hooks do claudiao atualmente instalados')
  .action(() => {
    listHooks();
  });

// ============================================================
// statusline
// ============================================================
const statusline = program
  .command('statusline')
  .description('Gerencia a statusline do claudiao (barra de contexto no rodape do Claude Code)');

statusline
  .command('install')
  .description('Instala a statusline de contexto (mostra dir, branch, modelo, % de contexto, custo)')
  .option('--force', 'Substitui statusLine existente de outra origem sem perguntar')
  .option('--dry-run', 'Mostra o que seria feito sem executar')
  .action(async (options: { force?: boolean; dryRun?: boolean }) => {
    await installStatusline(options);
  });

statusline
  .command('uninstall')
  .description('Remove a statusline do claudiao (preserva statusLine de outras origens)')
  .option('-y, --yes', 'Pula confirmacao interativa')
  .action(async (options: { yes?: boolean }) => {
    await uninstallStatusline(options);
  });

statusline
  .command('list')
  .description('Mostra a statusLine ativa e se foi instalada pelo claudiao')
  .action(() => {
    listStatusline();
  });

const enableCommand = program
  .command('enable')
  .description('Reativa agente, skill ou command desativado e volta a link-lo');

for (const [type, label] of [['agent', 'agente'], ['skill', 'skill'], ['command', 'slash command']] as const) {
  enableCommand
    .command(`${type} <name>`)
    .description(`Reativa um ${label} que foi removido`)
    .option('--dry-run', 'Mostra o que seria feito sem executar')
    .action((name: string, options: { dryRun?: boolean }) => {
      enableItem(type, name, options);
    });
}

enableCommand
  .command('list')
  .description('Lista o que esta desativado')
  .action(() => {
    listDisabled();
  });

const rules = program
  .command('rules')
  .description('Gerencia as regras globais em ~/.claude/rules (carregadas em toda sessao)');

rules
  .command('install')
  .description('Instala as regras globais que os hooks claudiao-* cobram')
  .option('--force', 'Sobrescreve regra existente que foi modificada localmente')
  .option('--dry-run', 'Mostra o que seria feito sem executar')
  .action((options: { force?: boolean; dryRun?: boolean }) => {
    installRulesCommand(options);
  });

rules
  .command('list')
  .description('Mostra quais regras estao instaladas e quais divergem do template')
  .action(() => {
    listRulesCommand();
  });

// ============================================================
// attribution
// ============================================================
const attribution = program
  .command('attribution')
  .description('Liga/desliga a atribuição do Claude Code (Generated with / Co-Authored-By) em commits e PRs');

attribution
  .command('off')
  .description('Desativa a atribuição em commits e PRs (settings.json)')
  .action(async () => {
    await attributionOff();
  });

attribution
  .command('on')
  .description('Reativa a atribuição padrão do Claude Code')
  .action(async () => {
    await attributionOn();
  });

attribution
  .command('status')
  .description('Mostra se a atribuição está ativa ou desativada')
  .action(() => {
    attributionStatus();
  });

// ============================================================
// Parse
// ============================================================
try {
  await program.parseAsync();
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  const prefix = err instanceof MalformedSettingsError ? 'Erro' : 'Erro inesperado';
  console.error(`\n  \x1b[31m✗\x1b[0m ${prefix}: ${message}\n`);
  process.exit(1);
}
