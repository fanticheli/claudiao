import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { configSpec, skippingRunner } from './configs.mjs';

if (!process.env.HOME || !homedir().includes('claudiao-bench-')) {
  process.stderr.write('setup-claudiao must run with HOME pointing at a benchmark sandbox\n');
  process.exit(2);
}

const spec = configSpec(process.argv[2] ?? 'claudiao');
if (!spec.install) {
  process.stderr.write(`config ${process.argv[2]} installs nothing\n`);
  process.exit(2);
}

const { install } = await import('../../dist/commands/install.js');
const { runGlobalMdStep } = await import('../../dist/commands/global-md-step.js');

const spawnRunner = (command, args) => {
  const result = spawnSync(command, args, { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] });
  return { status: result.error ? null : result.status, stdout: result.stdout ?? '' };
};

await install({ modules: spec.modules, runner: spec.skipMcpServers ? skippingRunner(spec.skipMcpServers, spawnRunner) : undefined });
if (process.exitCode) process.exit(process.exitCode);
const context7Registered = spawnRunner('claude', ['mcp', 'get', 'context7']).status === 0;
const { MODULES, resolveActiveModules } = await import('../../dist/lib/modules.js');
const activeModules = resolveActiveModules(spec.modules?.split(','));
const context7Expected = !(spec.skipMcpServers ?? []).includes('context7') && MODULES.some((module) => activeModules.includes(module.id) && module.mcpServers.some((server) => server.name === 'context7'));
if (context7Registered !== context7Expected) {
  process.stderr.write(`config ${process.argv[2] ?? 'claudiao'} expects context7 ${context7Expected ? 'registered' : 'absent'}, but it is ${context7Registered ? 'registered' : 'absent'}\n`);
  process.exit(1);
}
await runGlobalMdStep({ dryRun: false, createIfMissing: true, interactive: false });
