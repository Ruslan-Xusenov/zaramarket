/**
 * Integer-safe currency & basis-point commission helpers.
 * All amounts are stored in UZS (so'm) integers and rates in basis points (1% = 100 bps).
 */

export function percentToBps(percent: number): number {
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    throw new Error('Commission percent must be between 0 and 100');
  }
  return Math.round(percent * 100);
}

export function bpsToPercent(bps: number): number {
  return Number((bps / 100).toFixed(2));
}

export function calculateCommissionAmount(subtotal: number, commissionBps: number): number {
  if (!Number.isInteger(subtotal) || subtotal < 0) {
    throw new Error('Subtotal must be a non-negative integer');
  }
  if (!Number.isInteger(commissionBps) || commissionBps < 0 || commissionBps > 10000) {
    throw new Error('Commission bps must be between 0 and 10000');
  }
  // Exact integer half-up rounding: (subtotal * bps + 5000) / 10000
  return Math.floor((subtotal * commissionBps + 5000) / 10000);
}
