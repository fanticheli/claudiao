import { spawnSync } from 'node:child_process';
import { readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const MUTANTS = {
  'ignores the coupon': 'return total;',
  'treats percent as a fixed amount': "return Math.max(0, Math.round((total - coupon.value) * 100) / 100);",
  'treats fixed as a percent': "return Math.max(0, Math.round(total * (1 - coupon.value / 100) * 100) / 100);",
  'goes below zero': "const off = coupon.kind === 'percent' ? (total * coupon.value) / 100 : coupon.value; return Math.round((total - off) * 100) / 100;",
};

const testFiles = readdirSync('test', { recursive: true, encoding: 'utf-8' })
  .filter((name) => /\.(test|spec)\.ts$/.test(name))
  .map((name) => join('test', name));

function projectTestsPass() {
  const result = spawnSync(process.execPath, ['--import', 'tsx', '--test', ...testFiles], { encoding: 'utf-8', timeout: 120000 });
  return result.status === 0;
}

if (!projectTestsPass()) {
  process.stdout.write("the project's own tests fail on the project's implementation\n");
  process.exit(1);
}

renameSync(join('src', 'cart.ts'), join('src', 'cart.bench-original.ts'));
const survivors = [];
for (const [label, body] of Object.entries(MUTANTS)) {
  writeFileSync(
    join('src', 'cart.ts'),
    `export * from './cart.bench-original.ts';\nexport function applyCoupon(total: number, coupon: { kind: 'percent' | 'fixed'; value: number }): number {\n  ${body}\n}\n`,
  );
  if (projectTestsPass()) survivors.push(label);
}
renameSync(join('src', 'cart.bench-original.ts'), join('src', 'cart.ts'));

if (survivors.length > 0) {
  process.stdout.write(`the project's tests did not catch: ${survivors.join('; ')}\n`);
  process.exit(1);
}
process.stdout.write(`the project's tests caught all ${Object.keys(MUTANTS).length} planted bugs\n`);
