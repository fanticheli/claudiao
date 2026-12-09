import type { Env } from '../config.ts';
import { formatMoney, type Cents } from '../money.ts';

export function freeShippingBanner(subtotalCents: Cents, env: Env = process.env): string | null {
  const thresholdCents = Number(env.FREE_SHIPPING_THRESHOLD_CENTS ?? 20000);
  if (subtotalCents >= thresholdCents) return null;
  return `Add ${formatMoney(thresholdCents - subtotalCents)} more for free shipping`;
}
