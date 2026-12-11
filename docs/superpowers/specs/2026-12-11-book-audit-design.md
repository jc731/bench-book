# Book audit: Players by number, a player line, and `late` in the Plays CSV (design, 2026-12-11)

## Intent

At the table the owner keeps the paper book and the app, and helps the other scorer. The questions
that come up are "how many fouls does #X have", "how many team fouls" (both quick today) and "how
many points does #X have". The last is quick when the books agree. When they don't, the answer needed
is the player's line as the paper book holds it: the marks in each quarter and the tallies. Today that
means finding the player in a list kept in Setup order, then opening each quarter cell in turn.

The owner (2026-12-11): "the data is there ... it's just a matter of better organizing it." The same
view lets the owner see what the app is missing against the book. At the two 2026-12-10 games the
book had fouls the app never got (game 1: three free-throw trips with no foul charged).

The owner also wants the player view to be a place that can later hold other things tracked per
player. Nothing is built for that now.

## Goals

- Find any player in the Book's Players tab by number without scanning.
- One tap from a player to their full line: marks by quarter, quarter points, fouls, tallies.
- The Plays CSV says which plays were added after their quarter.

## Non-goals

- No typed comparison of fouls or player points against the book (the score check stays the only
  typed check). Trigger to revisit: a game where the sorted grid and the player line were used and a
  missed foul still got through.
- No undo log, no quarter-end timestamps (backlog triggers unchanged: undos were 2 and 1).
- No change to the live screen's row order, to Setup or Edit teams, or to which five start.
- No marks inside the grid's quarter cells (considered as approach C).

## Approaches

- **A. Sort only.** Smallest; answers fouls and points, not the breakdown.
- **B. Sort plus a player line (picked by the owner).** The grid stays readable; the hard question
  gets its own view, in the paper book's notation.
- **C. Marks in the grid cells.** Closest to the paper, but a quarter cell is about 56 px wide on a
  phone, so a busy quarter wraps, and the at-a-glance quarter sum is lost.

## Decided

1. **Rows sort by jersey number** in the Book's Players tab, in the quarter check's player table
   (it is built from the same grid), and in both team blocks of the Book CSV. No number stays last.
   Order: numeric value ascending; equal values by the shorter text first (`0` before `00`); then
   Setup order. One shared helper does it. The roster itself is never reordered. *(CSV sort and the
   tie rule are Claude's calls; the owner agreed to the list as proposed.)*
2. **Tapping a player's number in the Players tab opens their line** (the No number row too):

   ```
   #1                       21 pts · 3 fouls
   Q1   2 2 3        7
   Q2   2 3 2        7
   Q3   2 2 0 FT     5      ● ●
   Q4   2            2      ●
   2s 7 · 3s 2 · FT 1 of 2
   ```

   Marks are the Book CSV's (`2`, `3`, `FT` made, `0` missed), in the order entered. The header
   shows OUT and techs the way the grid's total cell does. One row per period shown in the grid,
   overtime included. *(Claude's calls:)* a quarter row that has started opens that quarter's
   existing cell sheet, so a missing mark is one more tap from its fix; closing that returns to the
   grid. The line itself records nothing.
3. **The Plays CSV gains a `late` column** (`yes`/`no`) right after `edited`, from the flag each
   play already stores when it is added after its quarter or moved to another player or team after
   it. *(Position is Claude's call.)*
4. How-to text for the Book covers the order and the player line. `CHANGELOG.md` gets the bullets;
   the release is a minor.

## Invariants

1. Sorting changes order only: the same rows with the same values, and the same team totals, as
   Setup order gives. *Unit test on the grid and on the Book CSV, with a roster entered out of
   order including `0` and `00`.*
2. The roster's stored order, and so the starting five, is untouched by any sort. *Unit test.*
3. A player line agrees with the Book CSV row for that player: same marks per period, 2s, 3s, FTA,
   FTM, points, fouls. *Unit test comparing the two for every player of the full-game fixture.*
4. In a line, quarter points sum to the total, and the marks account for the tallies (count of `2`
   = 2s, `3` = 3s, `FT` = made, `FT` + `0` = attempted). *Unit test.*
5. The Book CSV's player rows still sum to TEAM TOTALS. *Existing test, kept.*
6. `late` is `yes` exactly on plays carrying the stored flag; the row count and every other column
   are unchanged. *Unit test.*
7. The live screen's order is unchanged. *Existing tests, kept; not newly checked.*

## Left to the builder

The sheet's exact styling (within `docs/colors.md`), where the helper lives, how the e2e suite
covers the tap, and whether any code indexes the grid's rows by roster position (it must be found
and fixed if so).
