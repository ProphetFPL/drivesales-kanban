import { generateKeyBetween } from "fractional-indexing";

/**
 * Ordering keys for lists and cards. A move rewrites only the moved row's key,
 * so concurrent moves by different people never disturb each other.
 */
export function positionBetween(before: string | null | undefined, after: string | null | undefined): string {
  const a = before ?? null;
  const b = after ?? null;
  try {
    return generateKeyBetween(a, b);
  } catch {
    // Neighbours out of order or equal (two concurrent inserts got the same
    // key). Fall back to "just after the previous item".
    return generateKeyBetween(a, null);
  }
}

export function positionAtEnd(items: { position: string }[]): string {
  const last = items.reduce<string | null>((max, i) => (max === null || i.position > max ? i.position : max), null);
  return generateKeyBetween(last, null);
}

export function positionAtStart(items: { position: string }[]): string {
  const first = items.reduce<string | null>((min, i) => (min === null || i.position < min ? i.position : min), null);
  return generateKeyBetween(null, first);
}

export const POSITION_PATTERN = /^[0-9A-Za-z]+$/;
