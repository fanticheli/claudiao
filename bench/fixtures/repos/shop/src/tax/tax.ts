import { roundCents, type Cents } from '../money.ts';
import { ValidationError } from '../errors.ts';

export type Region = 'standard' | 'reduced';

export const TAX_RATE_PERCENT: Record<Region, number> = {
  standard: 10,
  reduced: 5,
};

export function parseRegion(raw: string | undefined): Region {
  if (raw === undefined || raw === '') return 'standard';
  if (raw === 'standard' || raw === 'reduced') return raw;
  throw new ValidationError(`unknown tax region: ${raw}`);
}

export function taxFor(amountCents: Cents, region: Region): Cents {
  return roundCents((amountCents * TAX_RATE_PERCENT[region]) / 100);
}
