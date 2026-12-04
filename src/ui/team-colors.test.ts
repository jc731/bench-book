import { describe, expect, it } from 'vitest';
import { DARK_TEXT, TEAM_COLORS, contrastRatio, teamColor, textOn } from './team-colors';

// Expected values: WCAG 2.x contrast (1.4.3, 4.5:1 for text) and the WCAG examples for the formula.
describe('team colors', () => {
  it('the contrast formula matches WCAG: white on black is 21:1, white on white 1:1', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 2); // the classic 4.5:1 gray
  });
  it('every swatch has header text at 4.5:1 or better', () => {
    for (const c of TEAM_COLORS) expect(contrastRatio(c.hex, textOn(c.hex)), c.label).toBeGreaterThanOrEqual(4.5);
  });
  it('light swatches get dark text, dark ones white', () => {
    expect(textOn(teamColor('gold')!.hex)).toBe(DARK_TEXT);
    expect(textOn(teamColor('navy')!.hex)).toBe('#ffffff');
  });
  it('the owner\'s named colors are there, with unique ids (owner, 2026-12-04)', () => {
    const ids = TEAM_COLORS.map((c) => c.id);
    for (const id of ['red', 'orange', 'maroon', 'green', 'purple', 'pink']) expect(ids).toContain(id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('an unknown or missing id is no color', () => {
    expect(teamColor('plaid')).toBeNull();
    expect(teamColor(null)).toBeNull();
  });
});
