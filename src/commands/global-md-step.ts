import inquirer from 'inquirer';
import { CLAUDE_MD, getGlobalMdSource } from '../lib/paths.js';
import { migrateGlobalMd, type GlobalMdResult } from '../lib/global-md.js';
import { info, success, warn, dim } from '../lib/format.js';

export interface GlobalMdStepOptions {
  dryRun: boolean;
  createIfMissing: boolean;
  interactive: boolean;
}

async function askToAddImport(interactive: boolean): Promise<boolean> {
  if (!interactive) return false;
  const { addImport } = await inquirer.prompt<{ addImport: boolean }>([
    {
      type: 'confirm',
      name: 'addImport',
      message: '~/.claude/CLAUDE.md does not import the claudiao template. Add the import line at the top (nothing else changes)?',
      default: true,
    },
  ]);
  return addImport;
}

function report(result: GlobalMdResult, dryRun: boolean): void {
  const would = dryRun ? '[dry-run] Would ' : '';
  switch (result.action) {
    case 'created':
      success(`${dryRun ? '[dry-run] Would create' : 'Created'} ~/.claude/CLAUDE.md importing the template, with a "Personal rules" section for you`);
      break;
    case 'converted':
      success(`${dryRun ? '[dry-run] Would convert' : 'Converted'} ~/.claude/CLAUDE.md from a link to the package into your own file that imports the template`);
      if (result.backup) dim(`${would}save the previous content to ${result.backup}: move any personal edit into "Personal rules"`);
      break;
    case 'import-refreshed':
      success(`${dryRun ? '[dry-run] Would update' : 'Updated'} the template import in ~/.claude/CLAUDE.md to the current package path`);
      break;
    case 'import-added':
      success(`${dryRun ? '[dry-run] Would add' : 'Added'} the template import at the top of ~/.claude/CLAUDE.md`);
      break;
    case 'unchanged':
      info('~/.claude/CLAUDE.md already imports the template');
      break;
    case 'kept-foreign-symlink':
      warn('~/.claude/CLAUDE.md is a link to a file outside claudiao; kept as is');
      break;
    case 'kept-without-import':
      warn('~/.claude/CLAUDE.md does not import the claudiao template; kept as is (run claudiao init to add the import)');
      break;
    case 'not-created':
      dim('No ~/.claude/CLAUDE.md; run claudiao init to create one');
      break;
  }
}

export async function runGlobalMdStep(options: GlobalMdStepOptions): Promise<GlobalMdResult | null> {
  const source = getGlobalMdSource();
  if (!source) {
    warn('global-CLAUDE.md not found');
    return null;
  }
  const result = await migrateGlobalMd({
    claudeMd: CLAUDE_MD,
    source,
    dryRun: options.dryRun,
    createIfMissing: options.createIfMissing,
    addImport: () => (options.dryRun ? Promise.resolve(true) : askToAddImport(options.interactive)),
  });
  report(result, options.dryRun);
  return result;
}
