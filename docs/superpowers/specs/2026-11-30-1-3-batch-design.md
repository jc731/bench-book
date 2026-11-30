# 1.3: the swap you can see, and six small fixes (design, 2026-11-30)

## Intent

The owner has games this week and the first outside scorers soon after. 1.3 fixes the one thing
that misled the owner at the 1.1 games, the activity swap, and gets the Usage CSV to measure what
the one-tap rows actually save, plus five small items from the backlog. The bench-scroll hint, the
both-teams editor and the foul-count visual need mockups and go to 1.4.

## 1. The swap, on the tap (owner-approved 2026-11-30)

**Why.** The owner, after two games on 1.1.1: "i wasn't catching it moving people... my focus gets
shifted to game from the app 'quickly' so it misses the move then I think it didn't do anything."
Today the swap waits for 2 s with no tap or scroll anywhere (`SETTLE_MS`), so the move and its 1 s
blue flash happen after the scorer has looked back at the court.

**Approaches.**
- A. Swap on the tap with no wait. The row moves while the +2 flash is still on it, so "recorded"
  and "moved" arrive as one blur.
- B. **Swap 500 ms after the tap, with a slide (chosen: my proposal, approved by the owner).** The
  tap's flash lands first, then the two rows slide past each other while the scorer's eyes are
  still on the screen.
- C. Keep a wait, shorter. Still timed against the scorer's attention, which is the failure.

**Decided.**
1. A play that changes a half's top five shows the new order **500 ms after that play**
   (`SWAP_BEAT_MS = 500`, replacing `SETTLE_MS`). The deadline is anchored to the **first** pending
   change: later taps, scrolls and further plays on that half do not push it back. When it fires,
   the half shows the newest order, so two plays inside the beat make one swap, and every row that
   moved up or down flashes. An Undo that reverts a swap follows the same rule. (Today's hook
   restarts its timer on every new target; that changes.)
2. The rows whose position changed **slide** from their old place to the new one over about 250 ms
   (a transform animation from their drawn positions). A swap that lands while a slide is still
   running cancels it and slides from wherever the rows are drawn. Then the existing blue flash
   (`FLASH_SWAP_MS`, 1 s) and the "#22 moved up" line, as today. With reduced motion, no slide:
   the flash only.
3. After a swap caused by a play entered **on that half** (a row's +2 or Foul, its play sheet, or
   its + Play), the list scrolls to the top, even after a hand scroll, so the row that moved up is
   in view. A swap caused by Undo or Redo (buttons on the bar, not on the list) never scrolls: a
   scorer who scrolled to the bench, tapped the wrong bench player and pressed Undo needs the bench
   still in view. With that split the 5 s hand-scroll hold (`HAND_SCROLL_HOLD_MS`,
   `scrollBackAllowed`) is no longer needed and is removed.
4. The 500 ms guard (`SWAP_GUARD_MS`) after a swap covers only the rows that moved in that swap
   (up and down), from when the swap was drawn. +2 and Foul on every other row record normally. The
   number area stays unguarded. Ruled 2026-11-30 (final review I2); this replaces "the half's +2 and
   Foul". Why: the swap now lands 500 ms after any play, so the guard window falls inside active
   entry, and a silent drop on a row that did not move loses a play during a catch-up burst. Only a
   moved row can be under a finger aimed at its old place.
5. Subs show at once, as today. The display order never changes the saved game.

The owner on the moved row under the thumb: "rarely are there going to be 'tap twice on purpose'
situations anyway, and the move is trivial and a good 'mental reset'."

## 2. Usage CSV: measure the plays, not the whole app

**Why.** `taps` counts every button tap after Setup, so taps per play read 2.60 on 0.12.2 and 2.50
and 2.53 on 1.1.1: the rows' saving is buried under Undo, Book, the checks and the menus.

**Decided (my call, after the critique).** One column is appended after `taps_per_play`, so older
columns keep their positions: `quick_plays`, the plays recorded by a row's +2 or Foul. Each one
saved exactly one tap against the old card-then-play flow, so `quick_plays` **is** the saving, and
`plays - quick_plays` is the plays that still go through a sheet (3s, free throws, fixes): the
number the free-throw and +3 triggers need. A separate play-path tap count was dropped: the 0.12.2
games have no such column, so it would have had no baseline. An out row's +2 or Foul opens the sheet
and is not a quick play. Taps the double-tap or swap guard ignores still count in `taps`, as today.

Not built: logging the cause of undos. Trigger: undos stay at about 5 a game after the swap change.

## 3. Tech button: "2 techs"

The bench/coach tech button reads `Tech` at zero, then `2 techs` (`1 tech`) in amber, replacing the
bare `Tech 2`, which beside `Full: 3` (timeouts left) read like a budget. The accessible name is
unchanged ("Bench / coach tech, 2 techs").

## 4. End of Q4 or OT: the score picks the main button

The sheet shows the app's score above the buttons ("App score: Home 42, Away 42"), so the scorer
checks it against the book before choosing. It keeps both buttons. **The main button (white fill, per `docs/colors.md`) is Start
overtime when the app's score is tied, and End game when it is not**; the other keeps today's
outline. With no opponent scored (a one-team game), neither is main, as today. The app's score can
be wrong, so this only orders the choice; it never skips the sheet.

## 5. Export without names

Final gets a checkbox above the downloads: **Leave names out**. When checked, the Book, Plays and Usage
CSVs carry no person's name: player names, coach, scorer and timekeeper are blank, team names read
Home and Away, **quarter-check notes are blank** (free text that can hold a name), and every
filename uses the date only (today the Usage filename carries the opponent). Numbers, plays, counts,
the date and the `entered_at` times are unchanged: the option removes names, not the game. For a
bug report or a public post. My call: team names go too, because a team name plus a date points to
a school's game.

## 6. Plays CSV for spreadsheets, and #0 with #00

- Two columns appended at the end of the Plays CSV: `game_date` and `opponent` (blank when names
  are left out).
- The Plays CSV's `number` column is written as `#00`, as the Book CSV already does, so a
  spreadsheet keeps #0, #00 and #05 apart. The column keeps its name and position. This fixes the
  cause, so no roster warning is needed (the owner had said a warning would be fine).
- The How-to's export section explains the Book CSV's `*` (a running score the app estimated past
  the last typed book total).

## 7. Team fouls on the quarter check: wait for a 1.2 game (owner to confirm)

The backlog item asked the check to compare team fouls, and its trigger fired at the 2026-11-24
game, which ran on 1.1.1. Since 1.2 the check shows each team's fouls for the quarter and a
per-player table of fouls in the quarter and the game, to read against the book. That is unproven
at a game. **Not built in 1.3**; the item stays open with a new trigger: a missed foul that gets
past the 1.2 table at a game.

## Invariants (each becomes a test, or is marked not checked)

1. A play that moves a row into the top five leaves the drawn order unchanged at 450 ms and changed
   at 550 ms after the tap (fake clock).
2. Two layout-changing plays on one half 300 ms apart give one swap, at 500 ms after the first, and
   both moved-up rows flash. Taps and scrolls during the beat do not move the deadline.
3. With reduced motion, no row has a transform during a swap.
4. After a swap from a row tap, the list's scrollTop reaches 0, including after a hand scroll; after
   a swap from Undo, scrollTop is unchanged.
5. The saved game JSON is deep-equal before and after a swap's beat, slide and flash have run.
6. `quick_plays <= plays`; a row's +2 adds 1 to both; an out row's +2 (it opens the sheet) adds 0 to
   `quick_plays`; a +3 from the sheet adds 1 to `plays` and 0 to `quick_plays`.
7. The Usage CSV's first 13 columns and the Plays CSV's 13 columns are unchanged in name and
   position.
8. A names-out export of all three CSVs, from a fixture whose roster, staff, team names **and a
   quarter-check note** carry invented names, contains none of those strings in any file or
   filename; its numbers and counts equal the normal export's.
9. The Plays CSV writes #0, #00 and #05 as `#0`, `#00`, `#05`.
10. The Q4 sheet's main button is Start overtime at a tied score and End game otherwise; a one-team
    game has no main button; the sheet shows the app's score.

## Not in 1.3

The bench-scroll hint (persona pass first), the both-teams editor with a Home/Away swap, the
striking foul count: 1.4, with mockups. Everything in "Figure out subs" in `docs/backlog.md`.
