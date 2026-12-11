const DIGITS = /^\d+$/;

/**
 * Jersey-number order, as the paper book lists players: numeric value ascending, equal values with
 * the shorter text first (`0` before `00`), then input order. Text that is not all digits sorts
 * after every number, in input order. Returns a new array; the input is never reordered.
 */
export function sortByNumber<T>(items: readonly T[], numberOf: (t: T) => string): T[] {
  const keyed = items.map((item, i) => {
    const text = numberOf(item);
    const digits = DIGITS.test(text);
    return { item, i, digits, value: digits ? Number(text) : 0, length: text.length };
  });
  keyed.sort((a, b) => {
    if (a.digits !== b.digits) return a.digits ? -1 : 1;
    if (!a.digits) return a.i - b.i;
    return a.value - b.value || a.length - b.length || a.i - b.i;
  });
  return keyed.map((k) => k.item);
}
