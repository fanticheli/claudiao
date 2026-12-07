import chalk from 'chalk';
import { output } from '../lib/format.js';

export function installPlugin(_name?: string): void {
  output.warn(`The 'claudiao install plugin' command was removed in v1.4.0.`);
  output.raw('');
  output.info('claudiao now only manages its own agents, skills and hooks.');
  output.info('To install Claude Code plugins (superpowers, claude-mem, etc.), use:');
  output.raw('');
  output.raw(`  ${chalk.cyan('claude /plugin install <plugin-name>')}`);
  output.raw('');
  output.info('Official documentation: https://docs.claude.com/en/docs/claude-code/plugins');
  process.exit(1);
}
