import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { catalogItems, checkCatalog, presetTokens, type CatalogBudget, type CatalogPreset } from '../lib/catalog-budget.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const PRESETS: CatalogPreset[] = ['default', 'all'];

const { values: options } = parseArgs({
  options: {
    templates: { type: 'string', default: join(ROOT, 'templates') },
    budget: { type: 'string', default: join(ROOT, 'catalog-budget.json') },
    base: { type: 'string' },
    summary: { type: 'string' },
  },
});

function signed(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

const budget = JSON.parse(readFileSync(options.budget, 'utf-8')) as CatalogBudget;
const { totals, problems } = checkCatalog(options.templates, budget);
const baseItems = options.base ? catalogItems(options.base) : null;

const lines = PRESETS.map((preset) => {
  const delta = baseItems ? ` (${signed(totals[preset] - presetTokens(baseItems, preset))} vs base)` : '';
  return `- ${preset}: ~${totals[preset]} of ${budget.presets[preset].maxFixedTokens} fixed tokens${delta}`;
});
const report = ['### Catalog budget', '', ...lines, '', ...(problems.length ? ['Problems:', ...problems.map((problem) => `- ${problem}`)] : ['No problems.']), ''].join('\n');

process.stdout.write(report);
if (options.summary) appendFileSync(options.summary, report);
if (problems.length) process.exitCode = 1;
