import { ValidationError } from './errors.ts';
import { toCents, type Cents } from './money.ts';
import { parseRegion, type Region } from './tax/tax.ts';

export type Env = Record<string, string | undefined>;

export interface ShopConfig {
  freeShippingThresholdCents: Cents;
  defaultRegion: Region;
}

const DEFAULT_FREE_SHIPPING_THRESHOLD_CENTS = 20000;

function parseThreshold(raw: string | undefined): Cents {
  if (raw === undefined || raw === '') return DEFAULT_FREE_SHIPPING_THRESHOLD_CENTS;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) throw new ValidationError(`invalid FREE_SHIPPING_THRESHOLD: ${raw}`);
  return toCents(value);
}

export function loadConfig(env: Env = process.env): ShopConfig {
  return {
    freeShippingThresholdCents: parseThreshold(env.FREE_SHIPPING_THRESHOLD),
    defaultRegion: parseRegion(env.DEFAULT_REGION),
  };
}
