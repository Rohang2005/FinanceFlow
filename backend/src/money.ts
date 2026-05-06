export function dollarsToCents(amount: number) {
  return Math.round(amount * 100);
}

export function centsToDollars(amountCents: number) {
  return amountCents / 100;
}

