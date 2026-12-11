# Book Audit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** List players by jersey number in the Book and its CSV, open a player's full book line from the Players tab, and export which plays were added late.

**Architecture:** One pure sort helper in `src/core`, applied where rows are built for display (`statsGrid`) and for the Book CSV (`pushTeamBlock`); the stored roster is never reordered. A pure view model for the player line in `src/ui/stats-logic.ts`, drawn by a new sheet opened from the Players grid's row header. The Plays CSV reads the `late` flag events already carry.

**Tech Stack:** Astro, Preact, TypeScript, Tailwind, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-11-book-audit-design.md`

## Global Constraints

- US English; players referred to gender-neutrally; invented names only in test data.
- Colors per `docs/colors.md`; run `pnpm colors:sync` if a class is added, and update the table if a color gets a new job (none is expected: the sheet uses gray, plus the existing amber/red foul states).
- No change to the live screen's row order, Setup, Edit teams, or starters.
- Every expected value in a test names its source (the spec's Decided or Invariants number, or the fixture row).
- Commits carry no attribution trailer. Nothing is pushed.

## Review Focus

1. A roster with `0` and `00`, and one entered out of order: `0` before `00`, then numeric (Task 1).
2. A number that is not digits (if Setup allows one): sorts after every numeric one, before No number, in Setup order; never throws (Task 1).
3. The No number row's line opens and shows its marks; its header never says OUT (Task 3).
4. A player with no plays: every quarter row shows the faint dot, tallies read `2s 0 · 3s 0 · FT 0 of 0` (Task 3).
5. A long quarter (10 marks) wraps inside the sheet at 360 px wide instead of pushing the points off screen; overtime periods get rows (Task 4 e2e).

---

### Task 1: Sort helper

**Files:** Create `src/core/number-order.ts`, `src/core/number-order.test.ts`.

**Interfaces:** Produces `sortByNumber<T>(items: readonly T[], numberOf: (t: T) => string): T[]`: a new array; numeric value ascending, equal values shorter text first, then input order; non-digit text after all digits in input order.

- [ ] Test (spec Decided 1): `['12','0','5','00','3']` → `['0','00','3','5','12']`; `['7','x','2']` → `['2','7','x']`; input array not mutated; two players both `4` keep input order.
- [ ] Run, see it fail; implement; run, pass; commit.

### Task 2: Sorted grid and Book CSV

**Files:** Modify `src/ui/stats-logic.ts` (`statsGrid`, the `rows` comment), `src/core/export-book.ts` (`pushTeamBlock`); tests in `src/ui/stats-logic.test.ts`, `src/core/export.test.ts`; adjust existing tests that index rows by Setup position.

**Interfaces:** Consumes `sortByNumber`. `StatsGrid.rows` becomes "by number, then No number". Consumers look rows up by `key` (`CellSheet`, `quarterPlayerRows`), so the check's table follows.

- [ ] Tests, on a game whose rosters are entered `12, 0, 5, 00, 3` with plays for each and a no-number play:
  - Invariant 1: grid rows as a set of `(key, cells, points, fouls, techs)` equal those built in Setup order; `grid.team` identical. Same for the CSV: player rows as a set equal, TEAM TOTALS row identical.
  - Decided 1: grid keys and CSV `NO.` column read `0, 00, 3, 5, 12`, then No number.
  - Invariant 2: `g.roster` and `g.oppRoster` deep-equal a copy taken before the calls.
  - Invariant 5: existing rows-sum-to-totals test still passes.
- [ ] Run, fail; implement (pair each roster player with its `team.players[i]` line before sorting; in the CSV sort `t.players` by the roster number via `byId`); run, pass.
- [ ] Any existing test whose expected order changed: update the order only, and list each in the commit body. No assertion is removed.
- [ ] `pnpm check`; commit.

### Task 3: Player line view model

**Files:** Modify `src/ui/stats-logic.ts`; test `src/ui/stats-logic.test.ts`.

**Interfaces:** Produces

```ts
export interface LineQuarter { period: number; label: string; marks: string; points: number; fouls: number; empty: boolean; tappable: boolean }
export interface PlayerLineView {
  title: string;            // '#1 Name' or 'No number'
  summary: string;          // '21 pts · 3 fouls', '… · OUT', with ' · 1 tech' when any (as totalText words them)
  foulState: 'ok' | 'warn' | 'out';
  quarters: LineQuarter[];  // one per StatsGrid.periods
  tallies: string;          // '2s 7 · 3s 2 · FT 1 of 2'
}
export function playerLineView(g: Game, side: Side, playerId: string | null): PlayerLineView | null; // null when the player is gone
```

`marks` is `marksByPeriod[p].join(' ')`; `empty` and `tappable` as the grid's cell (`cellPlays` empty, `cellTappable`).

- [ ] Tests:
  - Decided 2: a player with Q1 `FG2 FG2 FG3`, Q3 `FG2 FTX FTM` and two Q3 fouls → quarters marks `'2 2 3'`, `''`, `'2 0 FT'`, `''`; points `7,0,3,0`; fouls `0,0,2,0`; summary `10 pts · 2 fouls`; tallies `2s 3 · 3s 1 · FT 1 of 2`.
  - Invariant 3: for every player and No number on both sides of the full-game fixture used by `export.test.ts`, the view's marks per period, tallies and points equal that player's `bookCsv` row cells.
  - Invariant 4: quarter points sum to the summary's points; mark counts account for the tallies.
  - Review Focus 3, 4: No number line with five fouls has `foulState: 'ok'`; a player with no plays has all `empty` and zero tallies.
- [ ] Run, fail; implement; run, pass; commit.

### Task 4: The sheet and the tap

**Files:** Create `src/ui/PlayerLineSheet.tsx`; modify `src/ui/Book.tsx` (row header becomes a button; state for the open line); e2e in `e2e/book.spec.ts`.

**Interfaces:** Consumes `playerLineView`, `Sheet` from `EventSheet.tsx`. `PlayerLineSheet({ game, side, playerId, onQuarter, onClose })`; `onQuarter(period)` closes the line and opens the existing `CellSheet` for `{ side, playerId, period }`.

- [ ] The row header's button fills the 48 px row, `aria-label` `` `${label}: whole line` ``. Sheet title is the view's `title`; summary line; one row per quarter: label, marks (wrapping, `break-words`), points bold, one dot per foul as the grid draws them; a non-tappable (future) quarter is plain text, faint. Tallies line; a `Done` button (outlined, 48 px).
- [ ] e2e (Decided 2, Review Focus 5), at the suite's phone viewport:
  - seed a game, open Book, tap a player's number: the dialog shows the fixture's marks for Q1 and the tallies text;
  - tap that sheet's Q1 row: the cell sheet for Q1 opens, the line is gone; closing it shows the grid;
  - Escape closes the line;
  - the No number row opens a line titled `No number`;
  - a player given 10 Q1 marks: the sheet's `scrollWidth` equals its `clientWidth`;
  - the Players rows read in number order.
- [ ] `pnpm check && pnpm test:e2e`; fix any e2e that depended on Setup order (order only; list them in the commit body); commit.

### Task 5: `late` in the Plays CSV

**Files:** Modify `src/core/export-plays.ts`, `src/core/types.ts` (drop "Not exported" from the `late` comment); test `src/core/export.test.ts`; check `e2e/csv.ts` and any e2e reading Plays columns by position.

- [ ] Test (Invariant 6): a game with one play added to Q1 during Q2 (via `addToCell`) → header has `late` right after `edited`; that row `yes`, every other `no`; with the column removed, the file equals the pre-change output for the same game (compare against the other columns, not a stored snapshot).
- [ ] Run, fail; implement; run, pass; commit.

### Task 6: Words, backlog, release

**Files:** `src/ui/howto-content.ts` (+ its test if it pins text), `CHANGELOG.md`, `docs/backlog.md`.

- [ ] How-to, Book paragraph: players are listed by number; tap a number for the player's whole line.
- [ ] `CHANGELOG.md` under `## [Unreleased]`: three bullets (order, player line, `late` column).
- [ ] `docs/backlog.md`: a "From the 2026-12-10 games" entry (the usage numbers; free throws with no foul measured a second time, three trips in game 1; the owner's account that the book had the fouls; the typed foul comparison's trigger from the spec).
- [ ] `pnpm check && pnpm test:e2e`; commit; `pnpm release minor`. Do not push.

## Invariants (from the spec)

| # | Invariant | Where checked |
|---|---|---|
| 1 | Sorting changes order only | Task 2 unit tests (grid and CSV) |
| 2 | Stored roster order untouched | Task 2 unit test |
| 3 | Player line equals the Book CSV row | Task 3 unit test over the full-game fixture |
| 4 | Quarter points sum; marks account for tallies | Task 3 unit test |
| 5 | CSV rows sum to TEAM TOTALS | existing test, kept |
| 6 | `late` is `yes` exactly on flagged plays; nothing else changes | Task 5 unit test |
| 7 | Live order unchanged | existing tests only; not newly checked (no live code is touched) |

## Amendments after the critique (2026-12-11)

The spec was amended; where this plan and the spec differ, the spec wins. In short:

- Task 2: invariant 1's oracle is `derive(g)` by `playerId`, not rows "in Setup order". Add invariant 8
  (grid, `quarterPlayerRows` and the CSV `NO.` column in one order).
- Task 4: closing a cell sheet opened from the line returns to the line. e2e adds invariant 9 on the
  suite's out-of-order roster.
- Task 5: the column is `late_add`, appended last, from a new `addedLate?: true` on `GameEvent` set
  only by `addToCell` when `isLateAdd`. `export.test.ts` header assertions at the end of the row
  change; the first 15 names do not. Tests: late add `yes`; on-time play with a later player fix
  `no`; play moved to another quarter `no`. Usage equality in `e2e/usage.spec.ts`.
