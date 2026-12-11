import { describe, expect, it } from 'vitest';
import { sortByNumber } from './number-order';

const sorted = (ns: string[]) => sortByNumber(ns, (n) => n);

// Expected orders are the rule in docs/superpowers/specs/2026-12-11-book-audit-design.md, Decided 1.
describe('sortByNumber', () => {
  it('orders by numeric value, with 0 before 00', () => {
    expect(sorted(['12', '0', '5', '00', '3'])).toEqual(['0', '00', '3', '5', '12']);
  });

  it('puts text that is not digits after every number, in input order', () => {
    expect(sorted(['7', 'x', '2', '', 'b'])).toEqual(['2', '7', 'x', '', 'b']);
  });

  it('keeps input order for the same number', () => {
    const items = [{ id: 'a', n: '4' }, { id: 'b', n: '1' }, { id: 'c', n: '4' }];
    expect(sortByNumber(items, (i) => i.n).map((i) => i.id)).toEqual(['b', 'a', 'c']);
  });

  it('returns a new array and leaves the input as it was', () => {
    const input = ['3', '1', '2'];
    const out = sorted(input);
    expect(out).not.toBe(input);
    expect(input).toEqual(['3', '1', '2']);
  });
});
