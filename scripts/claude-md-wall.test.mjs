// CLAUDE.md loads into the blind ux-persona agent (seen in the v0.11.0 audit transcript), so it
// must name no control or screen (spec: docs/superpowers/plans/2026-11-10-testing-and-ux-audit.md,
// "The persona agent never reads the repo"). The list is hand-picked from src/ui/howto-content.ts
// and src/ui/reconcile-logic.ts EXPORT_NAME: distinctive labels only, since common words
// ("Book", "Save") would match ordinary prose. Add a label when a leak gets past it.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const LABELS = [
  'Whose number', 'No number', 'Stop asking', 'Ask whose number again',
  'Edit teams', 'Experiments', 'More menu', 'Quarter checks', 'Game details',
  'Start game', 'End game', 'Back to game', 'Leave names out', 'checks in',
  'Who went out', 'Who came in', "Who's on the floor", 'Starters', '+ Play',
  'Book CSV', 'Plays CSV', 'Usage CSV', 'How to use',
];

export function leaks(text) {
  return LABELS.filter((l) => text.toLowerCase().includes(l.toLowerCase()));
}

describe('CLAUDE.md information wall', () => {
  it('names no UI label the persona could use', () => {
    expect(leaks(readFileSync('CLAUDE.md', 'utf8'))).toEqual([]);
  });
  it('catches a label in any case', () => {
    expect(leaks('Edit teams mid-game from the more menu')).toEqual(['Edit teams', 'More menu']);
  });
});
