export const CONFIGS = {
  vanilla: { install: false, modules: 'none' },
  core: { install: true, modules: 'core' },
  'core-security': { install: true, modules: 'core,security' },
  'core-quality': { install: true, modules: 'core,quality' },
  claudiao: { install: true, modules: undefined },
  'claudiao-no-context7': { install: true, modules: undefined, skipMcpServers: ['context7'] },
  'claudiao-stacks': { install: true, modules: 'core,quality,security,frontend,stacks' },
};

export const CONFIG_NAMES = Object.keys(CONFIGS);

export function configSpec(name) {
  const spec = CONFIGS[name];
  if (!spec) throw new Error(`Unknown config: ${name}. Valid: ${CONFIG_NAMES.join(', ')}`);
  return spec;
}

export function configModules(name) {
  const spec = configSpec(name);
  const modules = spec.modules ?? 'defaults';
  return spec.skipMcpServers ? `${modules} without ${spec.skipMcpServers.join(', ')}` : modules;
}

export function skippingRunner(skipped, run) {
  return (command, args) => {
    if (command === 'claude' && args[0] === 'mcp' && args[1] === 'get' && skipped.includes(args[2])) return { status: 0, stdout: '' };
    return run(command, args);
  };
}
