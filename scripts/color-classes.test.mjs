import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { appColorClasses, colorClasses, docClasses, END, START, syncDoc } from './color-classes.mjs';

describe('colorClasses', () => {
  it('finds shaded colors, white and black, with opacity, and drops variants', () => {
    // Sources: Tailwind color utility syntax; `dark:`/`hover:` variants are deliberately dropped.
    const text = 'class="bg-sky-400 text-white dark:border-red-500 hover:bg-black/60 ring-amber-700"';
    expect(colorClasses(text)).toEqual(['bg-black/60', 'bg-sky-400', 'border-red-500', 'ring-amber-700', 'text-white']);
  });

  it('ignores utilities that are not colors', () => {
    // text-xs is a size, border-2 a width, ring-2 a width, bg-gradient-to-r a direction.
    expect(colorClasses('text-xs border-2 ring-2 ring-offset-2 bg-gradient-to-r w-14 h-[52px]')).toEqual([]);
  });

  it('does not match inside a longer word', () => {
    expect(colorClasses('xbg-sky-400 bg-sky-4000 my-bg-sky-400')).toEqual([]);
  });

  it('dedupes and sorts', () => {
    expect(colorClasses('text-white bg-sky-400 text-white')).toEqual(['bg-sky-400', 'text-white']);
  });
});

describe('the doc block', () => {
  it('round-trips through syncDoc and docClasses', () => {
    const doc = syncDoc('# Colors\n\nTable.\n', ['bg-sky-400', 'text-white']);
    expect(doc).toContain(START);
    expect(doc).toContain(END);
    expect(docClasses(doc)).toEqual(['bg-sky-400', 'text-white']);
    // Re-syncing replaces the block instead of adding a second one.
    const again = syncDoc(doc, ['text-white']);
    expect(again.split(START).length).toBe(2);
    expect(docClasses(again)).toEqual(['text-white']);
    expect(again.startsWith('# Colors\n\nTable.\n')).toBe(true);
  });

  it('reads a missing block as null', () => {
    expect(docClasses('# Colors\n')).toBeNull();
  });
});

// The check itself. A color change in src/ without a matching edit to docs/colors.md fails here.
// Sources: CLAUDE.md "Colors have one job each ... update it with any change"; the owner's rule
// that a repeat (colors.md drift found in the 1.1, 1.2 and 1.3 reviews) gets a check.
it('docs/colors.md lists exactly the color classes the app uses', () => {
  const listed = docClasses(readFileSync('docs/colors.md', 'utf8'));
  const used = appColorClasses('src');
  const added = used.filter((c) => !(listed ?? []).includes(c));
  const removed = (listed ?? []).filter((c) => !used.includes(c));
  const hint =
    `Color classes changed. New in src/: ${added.join(' ') || 'none'}. Gone from src/: ${removed.join(' ') || 'none'}. ` +
    'Update the table in docs/colors.md if a color took on or lost a job, then run `pnpm colors:sync`.';
  expect(listed, 'docs/colors.md has no generated color-class block; run `pnpm colors:sync`').not.toBeNull();
  expect({ added, removed }, hint).toEqual({ added: [], removed: [] });
});
