/**
 * Team colors (experiment, 1.5.1, owner 2026-12-04): a team's color fills its half's header band and a
 * stripe down the half's outer edge. It is identity only: the rows, their rings and dots, and every button
 * keep the one-job colors of docs/colors.md, so a red team's half still shows OUT in red on the row alone.
 * The header's text is white or near-black, whichever reads better on the swatch (at least 4.5:1, tested).
 */
export interface TeamColor {
  id: string;
  label: string;
  hex: string;
}

export const TEAM_COLORS: readonly TeamColor[] = [
  { id: 'red', label: 'Red', hex: '#c8102e' },
  { id: 'maroon', label: 'Maroon', hex: '#7a1f2b' },
  { id: 'orange', label: 'Orange', hex: '#e35205' },
  { id: 'gold', label: 'Gold', hex: '#f2b800' },
  { id: 'green', label: 'Green', hex: '#00703c' },
  { id: 'teal', label: 'Teal', hex: '#00778b' },
  { id: 'royal', label: 'Royal blue', hex: '#1d4ed8' },
  { id: 'navy', label: 'Navy', hex: '#13294b' },
  { id: 'purple', label: 'Purple', hex: '#582c83' },
  { id: 'pink', label: 'Pink', hex: '#e5539b' },
  { id: 'black', label: 'Black', hex: '#111111' },
  { id: 'silver', label: 'Silver', hex: '#a2aaad' },
];

/** The dark text choice: Tailwind's slate-950. */
export const DARK_TEXT = '#020618';
const WHITE = '#ffffff';

export function teamColor(id: string | null | undefined): TeamColor | null {
  return TEAM_COLORS.find((c) => c.id === id) ?? null;
}

/** WCAG 2 relative luminance of a #rrggbb color. */
export function luminance(hex: string): number {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = ch.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** White or near-black, whichever has more contrast on the swatch. */
export function textOn(hex: string): string {
  return contrastRatio(hex, WHITE) >= contrastRatio(hex, DARK_TEXT) ? WHITE : DARK_TEXT;
}
