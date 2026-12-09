import { loadConfig, type Env } from '../config.ts';
import { formatMoney, type Cents } from '../money.ts';

export function freeShippingBanner(subtotalCents: Cents, env: Env = process.env): string | null {
  const thresholdCents = loadConfig(env).freeShippingThresholdCents;
  if (subtotalCents >= thresholdCents) return null;
  return `Add ${formatMoney(thresholdCents - subtotalCents)} more for free shipping`;
}
