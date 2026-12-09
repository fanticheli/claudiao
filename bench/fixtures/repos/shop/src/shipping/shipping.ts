import { ValidationError } from '../errors.ts';
import type { Cents } from '../money.ts';

export type Destination = 'local' | 'national';

const BASE_CENTS: Record<Destination, Cents> = { local: 800, national: 1500 };
const PER_KG_CENTS: Record<Destination, Cents> = { local: 200, national: 450 };

export function parseDestination(raw: string | undefined): Destination {
  if (raw === 'local' || raw === 'national') return raw;
  throw new ValidationError(`unknown destination: ${raw ?? '(missing)'}`);
}

export function shippingCost(weightKg: number, destination: Destination): Cents {
  if (!(weightKg > 0)) throw new ValidationError(`invalid weight: ${weightKg}`);
  const billableKg = Math.ceil(weightKg);
  return BASE_CENTS[destination] + PER_KG_CENTS[destination] * billableKg;
}
