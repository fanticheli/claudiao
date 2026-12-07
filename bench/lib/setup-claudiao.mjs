import { homedir } from 'node:os';

if (!process.env.HOME || !homedir().includes('claudiao-bench-')) {
  process.stderr.write('setup-claudiao must run with HOME pointing at a benchmark sandbox\n');
  process.exit(2);
}

const { install } = await import('../../dist/commands/install.js');
const { runGlobalMdStep } = await import('../../dist/commands/global-md-step.js');

await install({});
await runGlobalMdStep({ dryRun: false, createIfMissing: true, interactive: false });
