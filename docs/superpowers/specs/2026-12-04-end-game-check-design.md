# 1.5: End game opens the last quarter's check; Final lists unchecked quarters first (design, 2026-12-04)

## Intent

At the 2026-12-03 game Q4 was never checked: the Book CSV went out with Q4 `pending` and the score
`18*`. Q1–Q3 get checked because ending them puts a check chip on Live; ending Q4 goes through the End
sheet to Final, where the export buttons come first and the unchecked list sits below them. Owner: "post
game it's not as obvious."

The owner's first idea was to make End Q4 lead to Check Q4, with a tie starting overtime once checked.
Three reviewers (UX, scorer's-table edge cases, an adversarial critic) turned it around. The check comes
**after** End game, never before overtime, because:

- the officials decide overtime, and the minute before it is busy; a check must never stand in its way;
- the app has no "Q4 over, overtime not decided" state: built on `endPeriod`, Q4's check would create an
  OT1 period and an `OT1 pending` row in the Book CSV (reproduced);
- the app's tie and the book's tie can disagree, so no check result may start overtime by itself; the
  End sheet keeps only ordering the choice (1.3 spec §4).

The critic's point stands as context: at this game the Q4 check would have compared 0 with 0 for our
team; the misses were fouls, which the check does not compare (backlog: free throws with no foul).

## Decided

1. **End game opens the check of the period it ends** (Q4 or an OT), from the End sheet and from
   Final's End game early, when that check is Not checked or Mismatch. Save and Later both go on to Final.
   A period already Matched, Fixed or Noted (say, after Reopen) goes straight to Final.
2. **Start overtime opens nothing new.** Live shows the `Check Q4` chip as after Q1–Q3.
3. **The double-tap guard covers the check's Later and Save** for `END_GUARD_MS` after End game opens it:
   they sit where the End sheet's buttons were.
4. **Final lists unchecked quarters above the exports.** While a period is Not checked, its Check is the
   white main button, the exports are outlined, and an amber line under Book CSV says
   `Q4 not checked: the Book CSV marks its score with a *.` A Mismatch keeps its Reopen link.
5. The How-to's overtime section says End game opens the Q4 check and Later skips it.

## Invariants (each a test)

1. Ending the game never creates a period: with no Start overtime, the Book CSV has no OT column.
   *e2e: the games that end in Q4 export no OT column (bonus, both-teams).*
2. Overtime is never held up: End Q4 → Start overtime goes to OT1 with no check page. *e2e full game.*
3. End game with Q4 Not checked shows Check Q4; Later shows Final with Q4 listed before the Book CSV
   button, and the CSV keeps Q4 `pending` and `*`. *e2e.*
4. Save there with matching totals shows Final with no Q4 row. *e2e.* The landing returns Final for a
   Matched, Fixed or Noted period and the check otherwise. *unit: `checkAfterEnd`.*
5. End game early lands on the current period's check. *e2e.*
6. A second tap within `END_GUARD_MS` of End game does not leave the check. *e2e.*
7. Deciding where to land never changes the game. *unit.*

## Not in 1.5

A check before the overtime choice (the owner's first idea; above). Making the End sheet's main button
follow the book's tie rather than the app's: today it uses our tapped total against their book-anchored
total, which cannot matter while Q4 is checked only after the sheet. Trigger: any change that lets Q4 be
checked before the End sheet.
