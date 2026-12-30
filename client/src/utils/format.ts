import type { Item } from '../types/item';

/**
 * Formats a positive numeric value in Philippine Pesos (₱).
 * Returns null if the value is not a valid positive number.
 */
export function formatPesoAmount(amount: number | string | null | undefined): string | null {
  if (amount === null || amount === undefined || amount === '') return null;
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return null;
  return `₱${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Returns true when an item has an active, valid damage/liability fee.
 */
export function hasItemLiability(
  item: Pick<Item, 'has_liability' | 'liability_amount'> | null | undefined
): boolean {
  if (!item || !item.has_liability) return false;
  const num = Number(item.liability_amount);
  return Number.isFinite(num) && num > 0;
}
