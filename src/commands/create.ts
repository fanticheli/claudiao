import { writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import chalk from 'chalk';
import inquirer from 'inquirer';
import slugify from '@sindresorhus/slugify';
import { CLAUDE_AGENTS_DIR, CLAUDE_SKILLS_DIR, getAgentsSavePath, getSkillsSavePath } from '../lib/paths.js';
import { createSymlink, ensureDir } from '../lib/symlinks.js';
import { renderAgentTemplate, renderSkillTemplate, DEFAULT_AGENT_TOOLS, DEFAULT_SKILL_TOOLS } from '../lib/templates.js';
import {
  validateAgentFrontmatter,
  validateSkillFrontmatter,
  hasErrors,
  hasWarnings,
} from '../lib/validate-frontmatter.js';
import { banner, success, error, warn, heading, info, raw } from '../lib/format.js';

export async function createAgent(description?: string): Promise<void> {
  banner();
  heading('Create a new agent');

  const answers = await inquirer.prompt([
    {
      type: 'input',
      name: 'description',
      message: 'Describe the agent (what it does, what it specializes in):',
      default: description,
      when: !description,
      validate: (v: string) => v.length > 10 || 'Use at least 10 characters',
    },
    {
      type: 'input',
      name: 'name',
      message: 'Agent name (kebab-case):',
      default: (ans: Record<string, string>) => {
        const desc = description || ans.description || '';
        // Extract a reasonable name from description
        const words = desc.toLowerCase()
          .replace(/[^a-z0-9\s]/g, '')
          .split(/\s+/)
          .filter((w: string) => w.length > 3 && !['que', 'para', 'como', 'com', 'uma', 'este', 'esse', 'especialista'].includes(w))
          .slice(0, 2);
        return slugify(words.join('-'), { lowercase: true }) || 'new-agent';
      },
      validate: (v: string) => /^[a-z][a-z0-9-]+$/.test(v) || 'Use kebab-case (ex: go-specialist)',
    },
    {
      type: 'input',
      name: 'title',
      message: 'Agent title (e.g. Go Specialist Agent):',
      default: (ans: Record<string, string>) => {
        return ans.name.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') + ' Agent';
      },
    },
    {
      type: 'input',
      name: 'intro',
      message: 'Intro sentence (who the agent is):',
      default: (ans: Record<string, string>) => {
        const desc = description || ans.description;
        return `You are a specialized senior engineer. ${desc}`;
      },
    },
    {
      type: 'input',
      name: 'scope',
      message: 'Scope (what the agent answers and what it does NOT answer):',
      default: 'Answer ONLY about the domain described above. For out-of-scope questions, point to the appropriate agent.',
    },
    {
      type: 'checkbox',
      name: 'tools',
      message: 'Available tools:',
      choices: [
        { name: 'Read', checked: true },
        { name: 'Write', checked: true },
        { name: 'Edit', checked: true },
        { name: 'Grep', checked: true },
        { name: 'Glob', checked: true },
        { name: 'Bash', checked: true },
        { name: 'WebFetch', checked: true },
      ],
    },
    {
      type: 'list',
      name: 'category',
      message: 'Category:',
      choices: [
        { name: 'Desenvolvimento', value: 'dev' },
        { name: 'Cloud & Infra', value: 'cloud' },
        { name: 'Qualidade & Seguranca', value: 'quality' },
        { name: 'Planejamento & Gestao', value: 'planning' },
        { name: 'Outro', value: 'other' },
      ],
      default: 'dev',
    },
    {
      type: 'list',
      name: 'model',
      message: 'Modelo:',
      choices: [
        { name: 'sonnet (recommended for routine and specialist work)', value: 'sonnet' },
        { name: 'opus (for review, security and architecture)', value: 'opus' },
      ],
      default: 'sonnet',
    },
    {
      type: 'input',
      name: 'whenToUse',
      message: 'When to use (separate scenarios with ;):',
      default: 'When the user asks about this agent\'s domain',
      filter: (v: string) => v.split(';').map((s: string) => s.trim()).filter(Boolean),
    },
    {
      type: 'input',
      name: 'principles',
      message: 'Agent principles (separate with ;):',
      default: 'Quality over speed; Follow the existing project patterns; Suggest tests for every change',
      filter: (v: string) => v.split(';').map((s: string) => s.trim()).filter(Boolean),
    },
    {
      type: 'input',
      name: 'antiPatterns',
      message: 'Anti-patterns it always flags (separate with ;):',
      default: 'Code without tests; Hardcoded secrets; Generic error handling',
      filter: (v: string) => v.split(';').map((s: string) => s.trim()).filter(Boolean),
    },
  ]);

  const finalDesc = description || answers.description;
  const agentContent = renderAgentTemplate({
    name: answers.name,
    description: finalDesc,
    title: answers.title,
    intro: answers.intro,
    scope: answers.scope,
    tools: answers.tools.length > 0 ? answers.tools : DEFAULT_AGENT_TOOLS,
    model: answers.model,
    category: answers.category,
    whenToUse: answers.whenToUse,
    principles: answers.principles,
    antiPatterns: answers.antiPatterns,
  });

  // Save the file
  const savePath = getAgentsSavePath();
  ensureDir(savePath);
  const agentFilePath = join(savePath, `${answers.name}.md`);

  if (existsSync(agentFilePath)) {
    const { overwrite } = await inquirer.prompt([{
      type: 'confirm',
      name: 'overwrite',
      message: `Agent ${answers.name} already exists. Overwrite?`,
      default: false,
    }]);
    if (!overwrite) {
      error('Cancelled.');
      return;
    }
  }

  writeFileSync(agentFilePath, agentContent);
  success(`Agent saved at ${chalk.dim(agentFilePath)}`);

  const validation = validateAgentFrontmatter(agentFilePath);
  if (hasErrors(validation)) {
    const errs = validation.issues.filter((i) => i.severity === 'error');
    error(`Invalid frontmatter: ${errs.map((i) => i.message).join('; ')}`);
    error('File saved but not linked. Fix the frontmatter and run `claudiao update`.');
    process.exitCode = 1;
    return;
  }
  if (hasWarnings(validation)) {
    const warns = validation.issues.filter((i) => i.severity === 'warn');
    warn(`Frontmatter warnings: ${warns.map((i) => i.message).join('; ')}`);
  }

  // Create symlink
  ensureDir(CLAUDE_AGENTS_DIR);
  const target = join(CLAUDE_AGENTS_DIR, `${answers.name}.md`);
  createSymlink(agentFilePath, target);
  success(`Symlink created at ~/.claude/agents/${answers.name}.md`);

  raw('');
  info(`Agent ${chalk.bold(answers.name)} is ready! Open Claude Code and it will be invoked automatically.`);
  raw('');
}

export async function createSkill(description?: string): Promise<void> {
  banner();
  heading('Create a new skill');

  const answers = await inquirer.prompt([
    {
      type: 'input',
      name: 'description',
      message: 'Describe the skill (what it does, which template/checklist it provides):',
      default: description,
      when: !description,
      validate: (v: string) => v.length > 10 || 'Use at least 10 characters',
    },
    {
      type: 'input',
      name: 'name',
      message: 'Skill name (kebab-case, it becomes the slash command):',
      default: (ans: Record<string, string>) => {
        const desc = description || ans.description || '';
        const words = desc.toLowerCase()
          .replace(/[^a-z0-9\s]/g, '')
          .split(/\s+/)
          .filter((w: string) => w.length > 3 && !['que', 'para', 'como', 'com', 'uma'].includes(w))
          .slice(0, 2);
        return slugify(words.join('-'), { lowercase: true }) || 'new-skill';
      },
      validate: (v: string) => /^[a-z][a-z0-9-]+$/.test(v) || 'Use kebab-case (ex: deploy-checklist)',
    },
    {
      type: 'input',
      name: 'title',
      message: 'Skill title:',
      default: (ans: Record<string, string>) => {
        return ans.name.split('-').map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      },
    },
    {
      type: 'checkbox',
      name: 'tools',
      message: 'Available tools:',
      choices: [
        { name: 'Read', checked: true },
        { name: 'Write', checked: true },
        { name: 'Edit', checked: true },
        { name: 'Grep', checked: true },
        { name: 'Glob', checked: true },
        { name: 'Bash', checked: true },
      ],
    },
    {
      type: 'input',
      name: 'whenToActivate',
      message: 'When to activate (separate scenarios with ;):',
      default: 'When the user asks for the template; When the checklist is needed',
      filter: (v: string) => v.split(';').map((s: string) => s.trim()).filter(Boolean),
    },
    {
      type: 'editor',
      name: 'templateContent',
      message: 'Template/checklist content (opens an editor):',
      default: '```markdown\n# Template\n\n- [ ] Item 1\n- [ ] Item 2\n- [ ] Item 3\n```',
    },
  ]);

  const finalDesc = description || answers.description;
  const skillContent = renderSkillTemplate({
    name: answers.name,
    description: finalDesc,
    title: answers.title,
    tools: answers.tools.length > 0 ? answers.tools : DEFAULT_SKILL_TOOLS,
    model: 'sonnet',
    whenToActivate: answers.whenToActivate,
    templateContent: answers.templateContent,
  });

  // Save the skill
  const savePath = getSkillsSavePath();
  const skillDir = join(savePath, answers.name);

  ensureDir(skillDir);
  const skillFilePath = join(skillDir, 'SKILL.md');

  if (existsSync(skillFilePath)) {
    const { overwrite } = await inquirer.prompt([{
      type: 'confirm',
      name: 'overwrite',
      message: `Skill ${answers.name} already exists. Overwrite?`,
      default: false,
    }]);
    if (!overwrite) {
      error('Cancelled.');
      return;
    }
  }

  writeFileSync(skillFilePath, skillContent);
  success(`Skill saved at ${chalk.dim(skillFilePath)}`);

  const validation = validateSkillFrontmatter(skillFilePath);
  if (hasErrors(validation)) {
    const errs = validation.issues.filter((i) => i.severity === 'error');
    error(`Invalid frontmatter: ${errs.map((i) => i.message).join('; ')}`);
    error('File saved but not linked. Fix the frontmatter and run `claudiao update`.');
    process.exitCode = 1;
    return;
  }
  if (hasWarnings(validation)) {
    const warns = validation.issues.filter((i) => i.severity === 'warn');
    warn(`Frontmatter warnings: ${warns.map((i) => i.message).join('; ')}`);
  }

  // Create symlink
  ensureDir(CLAUDE_SKILLS_DIR);
  const skillTarget = join(CLAUDE_SKILLS_DIR, answers.name);
  createSymlink(skillDir, skillTarget);
  success(`Symlink created at ~/.claude/skills/${answers.name}`);

  raw('');
  info(`Skill ready! Use ${chalk.yellow('/' + answers.name)} in Claude Code.`);
  raw('');
}
