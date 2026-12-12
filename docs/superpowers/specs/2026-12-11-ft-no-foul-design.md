# Free throws with no foul: a quiet prompt, and a line on the quarter check (design, 2026-12-11)

## Intent

A free throw for one team says the other team fouled. The owner marks the foul in the paper book
and sometimes never taps it in the app, so player fouls, team fouls and the bonus fall behind.
Measured twice: 2026-12-03 (8 free throws on 4 trips, 1 foul charged all game) and 2026-12-10 game 1
(3 trips with no foul). The score check cannot catch it: a foul moves no score.

The owner (2026-12-11): the order at the table is usually foul first, then the free throws, but
sometimes free throws first, then the foul. So the prompt must never block a free throw and must
clear by itself when the foul arrives. There is a game on 2026-12-12 to try it at.

## Goals

- While free throws are on the board with no foul to explain them, the live screen says so, quietly,
  one tap from charging the foul.
- What is still unexplained when the quarter ends shows on that quarter's check.

## Non-goals, anti-goals

- No rule engine: no bonus logic, no count of shots owed, no check that the right player shot.
- It never blocks or delays a play, never changes a check's status or the Book CSV, and never
  records anything the scorer did not tap.
- Not for a game that keeps one team only (no plays recorded for the other team).

## Approaches

- **A. A chip on the feedback line** (picked, with C). Uses the slot the quarter-check reminder
  uses; never in the way of the second shot; clears itself.
- **B. A line inside the free-throw sheet.** Where the eyes are, but one more thing on the busiest
  sheet, and gone when the sheet closes, which is when a shots-then-foul miss happens. Not built.
- **C. A line on the quarter check** (picked, with A) for what the quarter left unexplained.

## Decided

1. **A trip** is one team's free throws (made or missed) in one quarter with nothing between them
   but the other team's fouls and timeouts. A trip of n free throws needs one foul per three shots,
   rounded up (so 1 to 3 shots need one foul, 4 need two).
2. **A foul explains a trip** when it is the other team's (personal, tech or bench tech), in the
   same quarter, and comes no earlier than three plays before the trip's first free throw (timeouts
   and subs are not plays). Any later foul in the quarter counts, however late. Each foul explains
   one trip; trips take fouls in order, earliest first.
   *Known gap, accepted:* an ordinary foul by that team later in the quarter also clears an
   unexplained trip. Trigger to tighten (a window after the trip, or a foul tied to its trip): a
   game where a missed foul was hidden this way.
3. **Live: a chip on the feedback line**, `Away foul?` (the team that would be charged), while the
   current quarter has an unexplained trip. It takes the chip slot ahead of the check reminder and
   the not-exported warning; they return when it clears. Tapping it opens a sheet for that team:
   each player's number, No number, and **No foul to add**.
   - A number or No number records an ordinary foul now, exactly as that player's Foul button would
     (same feedback, Undo, bonus and foul-out behavior; an out player opens their own sheet and
     its warning instead).
   - No foul to add dismisses that trip: it is remembered on the game, can be undone, and records
     no play.
   - The chip also clears when the foul is entered any other way.
4. **Check: an amber line** on a quarter's check for each team still owing a foul there:
   `Home shot 3 free-throw trips in Q1; Away fouls explain 1.` with a **No foul to add** button
   that dismisses that quarter's unexplained trips for that team. A foul added from the check or a
   Book cell counts (it is later in the quarter). The line never affects Save or the check's status.
5. Only when the game has at least one play recorded for the other team.
6. How-to gains two sentences; `CHANGELOG.md` a bullet; the release is a minor (on by default).

## Invariants

1. The prompt records nothing by itself: with no tap on the chip, the sheet or the check's button,
   the game's plays, exports and usage counts are what they were before this change. *Unit: the
   detector is a pure read; e2e: Plays CSV rows after an ignored chip equal the plays tapped.*
2. A foul charged from the chip's sheet is the same event the row's Foul button records. *e2e:
   the feedback text, the row's foul count and the Plays CSV row are the same as for a row tap.*
3. Each foul explains at most one trip; a trip of n shots needs ceil(n / 3). *Unit tests.*
4. Replayed over the 2026-12-10 games' play order: game 1 leaves three unexplained trips (Q1, Q2,
   Q3, all charged to Away), game 2 none. *Unit test on those two play sequences, typed in by
   period, team and play type only.*
5. The check's status, Save and the Book CSV are unchanged by an unexplained or a dismissed trip.
   *Unit test on `checkPeriod` and `bookCsv`.*
6. Dismissing is undoable and survives a reload (it lives on the game). *Unit + e2e.*

## Left to the builder

The sheet's layout (it should look like the existing team pickers), exact wording of the chip's
accessible name, where the detector's module lives, and the How-to wording.
