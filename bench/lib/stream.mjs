const SUBAGENT_TOOLS = new Set(['Agent', 'Task']);
const STOP_EVENTS = new Set(['Stop', 'SubagentStop']);
const REASON_LENGTH = 160;

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function hookOutput(event) {
  const parsed = parseJson(String(event.stdout ?? event.output ?? '').trim());
  return parsed !== null && typeof parsed === 'object' ? parsed : null;
}

function firstText(...values) {
  const text = values.find((value) => typeof value === 'string' && value.trim().length > 0);
  return text === undefined ? '' : text.trim().replace(/\s+/g, ' ').slice(0, REASON_LENGTH);
}

export function classifyHook(event) {
  const output = hookOutput(event);
  const specific = output?.hookSpecificOutput ?? {};
  const exitCode = Number(event.exit_code ?? 0);
  const halted = output?.continue === false;
  const blocked = !halted && (exitCode === 2 || output?.decision === 'block' || specific.permissionDecision === 'deny');
  const plainStdout = output === null ? String(event.stdout ?? '').trim() : '';
  const contextEvents = ['UserPromptSubmit', 'SessionStart'];
  const injected =
    !blocked &&
    !halted &&
    (firstText(specific.additionalContext) !== '' || (contextEvents.includes(event.hook_event) && plainStdout !== ''));
  const failed = !blocked && !halted && exitCode !== 0;
  const reason = firstText(output?.reason, specific.permissionDecisionReason, output?.stopReason, specific.additionalContext, event.stderr, plainStdout);
  return { event: event.hook_event ?? event.hook_name ?? 'unknown', blocked, halted, injected, failed, reason };
}

export function reasonKey(reason) {
  const tag = /^\[([^\]]{1,40})\]/.exec(reason);
  if (tag) return `[${tag[1]}]`;
  return reason.slice(0, 60);
}

function toolGroup(name) {
  if (name.startsWith('mcp__')) return `mcp:${name.split('__')[1] ?? 'unknown'}`;
  return name;
}

export function parseStream(text) {
  const trace = {
    tools: {},
    skills: {},
    subagents: {},
    hooks: { runs: 0, injected: 0, toolDenials: 0, stopBlocks: 0, otherBlocks: 0, halted: 0, failed: 0, events: [] },
  };
  let result = null;
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    const event = parseJson(line);
    if (event === null) continue;
    if (event.type === 'result') result = event;
    if (event.type === 'assistant') {
      for (const block of event.message?.content ?? []) {
        if (block.type !== 'tool_use' || typeof block.name !== 'string') continue;
        const group = toolGroup(block.name);
        trace.tools[group] = (trace.tools[group] ?? 0) + 1;
        if (block.name === 'Skill') {
          const skill = String(block.input?.skill ?? 'unknown');
          trace.skills[skill] = (trace.skills[skill] ?? 0) + 1;
        }
        if (SUBAGENT_TOOLS.has(block.name)) {
          const agent = String(block.input?.subagent_type ?? 'general-purpose');
          trace.subagents[agent] = (trace.subagents[agent] ?? 0) + 1;
        }
      }
    }
    if (event.type === 'system' && event.subtype === 'hook_response') {
      const hook = classifyHook(event);
      trace.hooks.runs++;
      if (hook.injected) trace.hooks.injected++;
      if (hook.halted) trace.hooks.halted++;
      if (hook.failed) trace.hooks.failed++;
      if (hook.blocked && hook.event === 'PreToolUse') trace.hooks.toolDenials++;
      else if (hook.blocked && STOP_EVENTS.has(hook.event)) trace.hooks.stopBlocks++;
      else if (hook.blocked) trace.hooks.otherBlocks++;
      const outcome = hook.blocked ? 'blocked' : hook.halted ? 'halted' : hook.injected ? 'injected' : hook.failed ? 'failed' : null;
      if (outcome !== null) trace.hooks.events.push({ event: hook.event, outcome, reason: hook.reason });
    }
  }
  return { result, trace };
}
