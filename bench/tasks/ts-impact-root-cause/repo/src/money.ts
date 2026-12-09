export type Cents = number;

export function roundCents(value: number): Cents {
  return Math.floor(value);
}

export function toCents(amount: number): Cents {
  return Math.round(amount * 100);
}

export function formatMoney(cents: Cents): string {
  return `$${(cents / 100).toFixed(2)}`;
}
