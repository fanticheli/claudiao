export interface AgentTemplateInput {
  name: string;
  description: string;
  title: string;
  intro: string;
  scope: string;
  tools: string[];
  model: string;
  category: string;
  whenToUse: string[];
  principles: string[];
  antiPatterns: string[];
}

export interface SkillTemplateInput {
  name: string;
  description: string;
  title: string;
  tools: string[];
  model: string;
  whenToActivate: string[];
  templateContent: string;
}

export function renderAgentTemplate(input: AgentTemplateInput): string {
  const toolsStr = input.tools.join(', ');
  const whenToUse = input.whenToUse.map(w => `- ${w}`).join('\n');
  const principles = input.principles.map((p, i) => `${i + 1}. ${p}`).join('\n');
  const antiPatterns = input.antiPatterns.map(a => `- ${a}`).join('\n');

  return `---
name: ${input.name}
description: ${input.description}
tools: ${toolsStr}
model: ${input.model}
category: ${input.category}
---

# ${input.title}

${input.intro}

## Before you start

- Read the project \`CLAUDE.md\` if it exists
- Map the current architecture with Glob/Grep
- Identify the patterns and conventions already in use

## Scope

${input.scope}

## When to use

${whenToUse}

## Preferred tools

- **Glob/Grep** to map the project architecture and patterns
- **Read** to analyze configs and modules
- **Bash** to run commands
- **Edit** to change code

## Principles

${principles}

## Anti-patterns it always flags

${antiPatterns}
`;
}

export function renderSkillTemplate(input: SkillTemplateInput): string {
  const toolsStr = input.tools.join(', ');
  const whenToActivate = input.whenToActivate.map(w => `- ${w}`).join('\n');

  return `---
name: ${input.name}
description: ${input.description}
allowed-tools: ${toolsStr}
model: ${input.model}
---

# ${input.title}

## When to activate

Activate when the user is:
${whenToActivate}

## Template

${input.templateContent}
`;
}

export const DEFAULT_AGENT_TOOLS = [
  'Read', 'Write', 'Edit', 'Grep', 'Glob', 'Bash', 'WebFetch',
];

export const DEFAULT_SKILL_TOOLS = [
  'Read', 'Write', 'Edit', 'Grep', 'Glob', 'Bash',
];
