import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { catalogCounts, renderCatalogBlock, syncReadme } from '../lib/readme-catalog.js';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));

const { values: options } = parseArgs({
  options: {
    templates: { type: 'string', default: join(ROOT, 'templates') },
    readme: { type: 'string', default: join(ROOT, 'README.md') },
    write: { type: 'boolean', default: false },
  },
});

const current = readFileSync(options.readme, 'utf-8');
const expected = syncReadme(current, renderCatalogBlock(catalogCounts(options.templates)));

if (expected === current) {
  process.stdout.write('README catalog counts are up to date.\n');
} else if (options.write) {
  writeFileSync(options.readme, expected);
  process.stdout.write('README catalog counts updated.\n');
} else {
  process.stderr.write('README catalog counts diverge from templates/. Run `npm run readme:catalog` and commit the result.\n');
  process.exitCode = 1;
}
