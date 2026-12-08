import inquirer from 'inquirer';
import { CLAUDE_MD, STABLE_GLOBAL_MD, STABLE_GLOBAL_MD_IMPORT, getGlobalMdSource } from '../lib/paths.js';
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
  const saved = dryRun ? '[dry-run] Would save' : 'Saved';
  switch (result.action) {
    case 'created':
      success(`${dryRun ? '[dry-run] Would create' : 'Created'} ~/.claude/CLAUDE.md importing the template, with a "Personal rules" section for you`);
      break;
    case 'converted':
      success(`${dryRun ? '[dry-run] Would convert' : 'Converted'} ~/.claude/CLAUDE.md from a link to the package into your own file that imports the template`);
      if (result.backup) dim(`${saved} the previous content to ${result.backup}: move any personal edit into "Personal rules"`);
      break;
    case 'import-refreshed':
      success(`${dryRun ? '[dry-run] Would point' : 'Pointed'} the template import in ~/.claude/CLAUDE.md at ${STABLE_GLOBAL_MD_IMPORT}, which survives Node version changes`);
      if (result.backup) dim(`${saved} the previous content to ${result.backup}`);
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
  if (result.copy === 'created') success(`${dryRun ? '[dry-run] Would copy' : 'Copied'} the template to ${STABLE_GLOBAL_MD_IMPORT}`);
  if (result.copy === 'updated') success(`${dryRun ? '[dry-run] Would refresh' : 'Refreshed'} ${STABLE_GLOBAL_MD_IMPORT} from the package template`);
}

export async function runGlobalMdStep(options: GlobalMdStepOptions): Promise<GlobalMdResult | null> {
  const source = getGlobalMdSource();
  if (!source) {
    warn('global-CLAUDE.md not found');
    return null;
  }
  const result = await migrateGlobalMd({
    claudeMd: CLAUDE_MD,
    stableCopy: STABLE_GLOBAL_MD,
    importPath: STABLE_GLOBAL_MD_IMPORT,
    source,
    dryRun: options.dryRun,
    createIfMissing: options.createIfMissing,
    addImport: () => (options.dryRun ? Promise.resolve(true) : askToAddImport(options.interactive)),
  });
  report(result, options.dryRun);
  return result;
}
