# Backlog

What might come next for Bench Book, and why. Nothing here has a date. An entry with a
**Trigger** waits for that event before it is designed or built.

The 1.0 checklist lives in `docs/releases/1.0-checklist.md`; it is met, and 1.0.0 shipped on
2026-11-24. Anything not on that checklist goes to 1.x.

## Follow up with the owner after the first game on 1.3

Ask after the first game played on 1.3 (owner, 2026-11-30):

- **Did the swap get seen?** 1.3 swaps 500 ms after the play, slides, then flashes for 1 s: all over
  about 1.75 s after the tap. If moves are still missed, add a lasting marker on the moved-up row
  (for example a small up-arrow until the next tap on that half). Held back until then.
- **Did the 1.2 per-player table catch fouls?** The team-fouls-on-the-check item waits on this.
- **The Usage CSV's new `quick_plays` column**: the first measured saving from the one-tap rows.
- **Logging the cause of undos (not built).** Trigger: undos stay at about 5 a game after the 1.3
  swap change; then log what each undo reversed (spec §2).
  The pattern to look for (owner, 2026-12-04): a play undone and re-entered with the same number on
  the other team (`#11` Away undone, `#11` Home added), or a near number (`#1` for `#11`), when both
  teams have a player with that number or the tap came before the number was read. The Plays CSV
  drops undone plays, so this needs the undo log; most undos are plain slips (owner).
- **Team fouls on the quarter check (not built).** Trigger: a missed foul that gets past the 1.2
  per-player table at a game (spec §7).

**Answers from the first game on 1.4.0 (2026-12-03):**

- The swap was seen: "auto scroll/sub was lovely" (owner). No marker needed.
- `quick_plays`: 30 of 45 plays were one-tap. 110 taps, 2.44 taps per play, 2 undos, 2 subs.
- Undos were 2, under the trigger of about 5, so undo-cause logging stays unbuilt.
- The per-player table is unanswered: Q4 was never checked (the Book marks `18*`). The missed fouls
  in this game (see "Free throws with no foul" below) were not caught by any check.

## From the 2026-12-10 games (owner)

Two away games on 1.5.1 against one opponent: 18-38 (a 5th/6th game, kept less closely in the app)
and 47-29.

- **Usage.** 45 and 70 plays kept; 1.87 and 1.89 taps a play, the lowest yet (2.44 on 2026-12-03);
  30 and 46 one-tap plays; 2 and 1 undos, so undo-cause logging stays unbuilt. All eight quarter
  checks matched, both Q4s included (the 1.5.0 End game change).
- **Free throws with no foul, measured a second time.** Game 1: three trips by Home (a single in
  Q1, pairs in Q2 and Q3) with no foul charged to Away, which shows 2 fouls for the game. Game 2:
  every trip has its foul. The owner: the book had the fouls; they were marked there and missed in
  the app, and not fixed. See "Free throws with no foul" below.
- **Book audit (built, 1.6).** Players by number, a player's whole line from their number, and
  `late_add` in the Plays CSV. Spec: `docs/superpowers/specs/2026-12-11-book-audit-design.md`. The
  owner expects the player line to hold more per-player things later; nothing is built for that.
  Follow up after the first game on it: was the line used to answer the other scorer, and did the
  sorted grid catch a missed foul?
- **Free throws with no foul (built, 1.7).** A chip on the live feedback line and an amber box on
  the quarter check. Spec: `docs/superpowers/specs/2026-12-11-ft-no-foul-design.md`. Follow up
  after the 2026-12-12 game: did the chip show when a foul was missed, did it ever show wrongly,
  and was it in the way? Limits, each with its trigger:
  - Any later foul by that team in the quarter clears an unexplained trip, and so does an ordinary
    foul within three plays before it. Trigger to tighten: a Plays CSV with a free-throw trip whose
    foul the book has and the app lacks, and no chip seen.
  - Free throws caught up several plays after their foul (same quarter, entered live) show a chip
    though the foul is in. Trigger: the owner dismisses a chip that was wrong.
  - The timeout clock (Experiments) covers the feedback line while open, so the chip waits behind
    it. Trigger: a foul missed during a timeout with the clock on.
  - A double tap on a button at the foot of a sheet can land its second tap on the bottom bar
    (Undo, Book, End Q, More) once the sheet closes. The free-throw sheet guards against it for
    0.4 s; the other sheets (Done on a Book cell, the More menu) do not. Theoretical. Trigger: a
    quarter ended, or a play undone, by a tap the owner did not mean.
  - **Before the next `/ux-audit` run:** `docs/ux-audit/scenario.md` event 50 scripts a shooting
    foul and expects no foul charged in Q4, and event 22's free throws come before event 23's
    foul. A persona shown the chip may add a foul and fail the end-state compare. Fix the
    scenario's expected fouls first.
- **A typed comparison of fouls or player points against the book (not built).** Trigger: a game
  where the sorted grid and the player line were used and a missed foul still got through.
- **The player line on the live screen's player sheet (not built).** Trigger: the owner reaches
  for a player's line mid-play, without leaving the live screen.
- **No per-player line for an opponent kept wholly as No number.** Trigger: the other scorer asks
  about one of those players in such a game.
- **Two games against one opponent on one day export under the same filenames** when the team name
  is blank (the browser adds `(1)`). The owner: not a big deal. Left alone.

## From the 2026-12-03 game (owner)

An 18-51 loss on 1.4.0, the opponent with about 22 players.

- **The roster cap: 15 a team** (the owner remembered it as 18). It came from the paper book's
  player lines (owner) and was set in the first design (2026-11-10). The opponent's extra players
  went to No number (5 points in Q4). Dropped with no limit in its place (owner, 2026-12-04):
  rows have scrolled inside their half since 0.9, and a test covers 20 a side on screen and in the
  Book CSV.
- **Free throws with no foul: a light check** (owner). A free throw for a team says the other team
  fouled, and the foul is easy to forget. At this game Home shot 8 free throws on 4 trips and the
  Away side was charged 1 foul all game, so at least 3 fouls are missing, along with the team-foul
  count and bonus that follow from them. The owner likely left them out because the fouls were not
  the official score. Shape to design: when a free throw is recorded with no foul by the other team
  shortly before it, a quiet prompt to add one (to a player, or No number). Ties to "nudges" under
  After 1.0. Measured: 3 or more missed fouls in one game.
- **Saved teams** (owner, not high priority). Keep rosters on the phone by a name the scorer picks
  (5th/6th, 7th, 8th; JV, Varsity) for our side, and each opponent by name, so Setup can pick a
  past team and edit it. Today only our last roster is remembered. The owner noted that it could
  later allow stats over time for players who play on several teams. Open questions for the
  design: how a player on two teams is recognized as one person (name, number, or a link the
  scorer makes), and where game history lives (the app keeps one game today).

- **Color schemes** (owner, 2026-12-04, for fun). 8–10 color options, with light and dark
  predefined. The owner expects the accessibility work to be the hard part: every scheme has to keep
  the one-job colors apart (amber caution, red out, blue action, white main, green done;
  `docs/colors.md`) and pass contrast, which `docs/colors.md` and the a11y checks would then need per
  scheme. A first cut could be light and dark only.
- **Q4 check: done in 1.5** (owner, 2026-12-04): End game opens the period's check; Final lists
  unchecked quarters first. Design: `docs/superpowers/specs/2026-12-04-end-game-check-design.md`.
  Trigger to revisit: a Book CSV exported with Q4 `pending` on 1.5 or later.

## From the 2026-12-01 games (owner)

Two games, both scored on 1.1.1 although 1.3.1 had been live since 2026-11-30, so the 1.3
follow-up above still waits for a game on 1.3 or later. Usage CSVs: 187 taps, 89 plays, 7 undos,
2.10 taps per play (a 41-43 game); 92 taps, 48 plays, 2 undos, 1.92 (a 12-54 game). No subs, edits,
deletes or late adds in either. On the same version the 2026-11-24 games ran 2.50 and 2.53.

- **Earlier quarters' scores at a glance, mid-game** (owner, 2026-12-01, "nothing major"). The
  case: in Q4, looking up the other team's score for Q2. The owner's idea: a change to the Running
  score page so it shows the book's items, not only the grid. Today the Book's Players tab has a
  Score row with both teams' score after each quarter, and the Running score grid marks where each
  quarter ended for our team only. Trigger: the owner looks for an earlier quarter's score again at
  a game on 1.3 or later and the Score row does not answer it.
- **The phone stayed on 1.1.1 through two trips past Setup (not built, cause not confirmed).** The
  update offer shows only on Setup, and only once the browser has found the new worker; the app
  asks for it once per page load, so an installed app left open for days may never ask. The owner
  will watch for the update button when starting the next game (2026-12-01). Trigger: Setup shows
  no update button while the live site is ahead of the phone; then check for an update whenever
  the app comes back to the foreground. The 2026-12-03 game ran 1.4.0, so the update came through.

## The 1.3 batch (owner, 2026-11-30)

Rulings from the owner's read of the backlog after 1.2.1, with two games that week to test on and
the first outside scorers to follow. In order:

**Status after 1.3.0:** items 1, 2, 5, 8, 9 and 10 shipped in 1.3.0 (design:
`docs/superpowers/specs/2026-11-30-1-3-batch-design.md`). Two changes from this list as built: the
swap guard covers only the rows that moved, not the whole half, so a catch-up burst never loses a
tap on another row; and the Plays CSV writes `#00` instead of a roster warning, which fixes the
spreadsheet merge at its cause. Items 3, 4 and 6 are 1.4, with mockups. Item 7 waits on the
follow-up above.

1. **Usage counter split.** `taps` counts every button tap after Setup (Undo, Book, End Q, the
   check page, Later, Save, the More menu, timeouts), so taps-per-play is per-game overhead over
   plays: 2.60 on 0.12.2 (70 plays), 2.50 and 2.53 on 1.1.1 (two games on 2026-11-24: a 5th/6th
   grade game with two halves and a running clock, 22 plays; an 8th grade game, 59 plays, 5 late
   adds, 5 undos). Count the taps that record a play apart from the rest, and one-tap plays against
   sheet plays, so the free-throw and +3 triggers can fire. Undos run about 5 a game on both
   versions, and nothing says what caused them.
2. **The activity swap: instant, with a short animation.** The owner's report from the 1.1 games:
   "I wasn't catching it moving people." The 2 s settle delay lets the scorer's eyes go back to the
   game before the row moves, so the move is missed and the swap looks like it did nothing. Owner's
   direction: swap at once and animate the rows trading places, so the eye follows it. Design note:
   the delay existed so a row never moves under the thumb; the 500 ms guard on +2/Foul after a swap
   stays, and the animation must not block the next tap. The jersey-number order option stays a
   candidate behind this.
3. **A hint that the bench scrolls** (with 11+ players, cut-off rows look like a glitch; audits
   v0.9.0 and v0.11.0). Owner: minor and minimalistic; run it past a few UX/UI personas before
   building.
4. **Edit both teams mid-game, and swap Home and Away.** Replaces "a new opposing player can only
   be added after picking a play" (audits v0.9.0 F2, v0.11.0 F4): a team editor for both teams, which
   also switches which side is Home, something like a "back to Setup" page option. Today's
   ⋯ → Edit teams is the starting point.
5. **Plays CSV for spreadsheets.** #0 and #00 merge in Excel; no date or opponent columns; explain
   `*`. Owner: not urgent, those numbers are rare; a warning at Setup when 0 or 00 is entered is
   enough for the merge.
6. **A more striking foul count per player** (owner, 2026-11-24): the dots are small; for example
   the row's background filling in step by step with each foul.
7. **Team fouls on the quarter check.** Its trigger (a second game with a missed foul) fired at the
   2026-11-24 8th grade game.
8. **Export without names**: a choice on the export screen that blanks the name column, so a CSV
   can go on a bug report or be shared.
9. **Tech button wording**: today "Tech" then "Tech 2" in amber. The 2 has no unit, and beside
   "Full: 3" (timeouts left) it reads like a budget. Suggested: "2 techs".
10. **End Q4 follows the score**: one step whose main button is Start overtime when the app's score
    is tied and End game when not, the other kept as a small option, since the app's score can be
    wrong.

After the batch: the **cross-scorer check** (see "After 1.0" below). Much later, Phase 2 territory:
two scorers keeping one game together and confirming each other's entries in a shared session
(a worker or similar; the app has no server today).

Ruled out: a confirm when ending Q1 to Q3 (trigger to revisit: a quarter ended by mistake). +3
stays off the row and free throws stay a popup; the 8th grade game had more 3s, not enough to move.
Worth a design pass on their tap cost once item 1 measures it.

## Figure out subs (later release)

The owner hasn't settled what the lineup should do (2026-11-19, still torn after the 2026-11-18
game; reaffirmed 2026-11-30). With the floor/bench emphasis gone, an easy way to set starters or
rearrange the lineup matters more, for example a Starters toggle in team Setup. Trigger: the owner
settles what the lineup should do; then design it again with mockups, reviewed by the same group,
with room for the 1.1 one-tap buttons. Everything about subs nests here (owner, 2026-11-30):

- Audit v0.11.0 (2026-11-20, F1): a first-timer did not see the one-shade floor/bench cue.
- **A line-change view** for several subs at once, including several missed ones: move or swap
  multiple players between floor and bench in one place (drag and drop, or tap-to-swap). The 0.9
  critics rejected drag for single subs (hard to discover, fights the bench's scrolling), and "Who's
  on the floor?" already toggles several players at once, so the design starts from what a real
  game shows that sheet missing.
- **A sub that belongs to an earlier quarter has no home**: adding a missed foul from the check
  puts the player on the floor now (audit v0.9.0 F1). The check's Add play could ask who went out.
  Audit v0.11.0 (F2): 0.11 no longer promotes, but the Q2 sub went in as a Q3 one.
- Cards regroup after every sub (three 0.9 reviewers): the incoming player could take the outgoing
  player's slot instead.
- "Who's on the floor?": a tapped player stays under the old heading (audit v0.9.0 F3).
- **A warning when a play is credited to a bench player** (owner, 2026-11-23, from audit v0.11.0
  F5). Low priority with the floor/bench emphasis gone (owner, 2026-11-25); word it as a check on
  the slip, not the old lineup prompt.
- Accessibility: "pressed" rows in Who went out? read wrong to a screen reader; 40 px timeout
  buttons; larger phone text pushes timeouts below the fold.

## Open: smaller items left over from the 0.9 audits

- "Stop asking this game" sits beside No number and can only be undone right away.
- Explain the bonus and amber team fouls in the How-to; say the first five start on Setup;
  "Full: 3" doesn't say left or used; two Save buttons on the check with a play open.

## After 1.0 (1.x)

- **1.1: efficiency (UI refinement).** Measure taps and fixes per play, then cut them. Direction
  (owner, 2026-11-18): one tap on a card for +2, +3 and Foul; free throws stay a popup.
  - First real game on 0.9 (2026-11-17, both teams, OT, a foul-out, no techs or bonus; the CSV
    stays out of the repo because it has real names): 68 entries, of which 19 2's, 18 fouls,
    13 FT made, 9 FT missed, 6 3's and 3 timeouts. About 1.96 taps per entry today; with one-tap
    2/3/Foul and FTs unchanged, about 1.3 (43 of 68 become one tap).
  - Target: the owner's 1.25–1.5 is an arbitrary number. Track two numbers together: taps per
    entry on a real game's mix, and fixes per game (undos, Book edits, late catch-up entries), so a
    faster card that causes more mis-taps doesn't count as a win.
  - Data points from that game, not bugs: free throws come when subs are busiest, so a pair often
    gets broken up (close the sheet, record the sub, come back), and one pair landed on two
    players; missed free throws were caught up in a burst later. The owner's attention fades late in
    each half (a 5th foul for one player is missing from the log, likely in Q2 or Q4). The player
    stats page and the quarter check are where these get caught.
  - Today's cards are about 88 px wide and 60 px tall at 390 px (computed from the layout,
    2026-11-18), so three 44 px one-tap buttons (+2, +3, Foul) don't fit on a card. 1.1 needs its
    own layout decision.
  - Owner's candidate layout (2026-11-23, tabled): one full-width card per row in each half, a
    little taller, leaving room for +2, +3, Foul and maybe FT made/missed on the card. Check
    against 10 a side with no scroll at 390 × 664 before building.
  - Activity swap (0.12.2): the owner finds 8 s (`SETTLE_MS`) long and suggests 2–3 s; left at 8
    until after 1.0 (owner, 2026-11-23). Also for later: animate the two cards trading places.
  - Tap volume still felt high at the 2026-11-18 game (owner); 0.10's Usage CSV gives the baseline.
  - Still useful before designing: 30–40 real play-by-plays (high school or junior high) for the
    play mix, so the design isn't fitted to one game.
- **Row order: an option to keep rows sorted by jersey number** (owner, 2026-11-24). Subs continue
  to prove optional: the 2026-11-23 game recorded none. A customization setting, next to "Our team
  on the left", choosing between the activity swap and a fixed number order. Waits behind 1.3
  item 2, the instant swap, which may settle it.
  Owner, 2026-12-04, after the first game on 1.4: keep the swap (it worked) and order the rows
  below the top five by plays, most first, with ties by jersey number. Open question: whether
  "plays" counts every play or only points and fouls.
- **Maybe: nudges when something happens**, e.g. a foul while the other team is in the bonus
  suggests free throws for the fouled team. Only as a way to make things better, not a rule engine.
- Cross-scorer check at halftime and end of game: compare what you recorded with the other
  team's scorer and talk through any difference.
- Tablet-size release test.
- Notifications: alerts for timeouts remaining, a player in foul trouble or fouled out, the team
  fouls reaching the bonus, and so on. Open question for the design: on-device alerts for the
  scorer, or push notifications to other people's phones (a coach, a parent), which would need
  a server the app doesn't have today.
- Share: post the score, or the stats after the game, to social media, so a team can send results
  out from the app (the phone's share sheet, with a text or image summary).

## After 1.1: from the one-tap rows design (2026-11-24)

Left out of 1.1 on purpose; each waits for its trigger.

- **A free-throw strip** that stays open and closes on the next play (about 11 taps a game, the
  popup's Done). It changes the owner's "free throws stay a popup" call, so it waits for the owner.
  Trigger: the owner reopens that call, or the Usage CSV shows free throws as the biggest tap cost.
- **Shorter rows on short screens.** Rows stay 56 px whatever the roster. Trigger: more than 2
  scroll-then-tap plays per game in the Usage CSV.
- **Padding against Android's back-swipe** on the Away half's right edge, where +2 and Foul sit.
  Trigger: a misfired back gesture at a game.
- **Log taps within 1 s of a swap**, ignored or not, to see the guard's cost. Trigger: an undo
  right after a swap.
- **Names on rows** as an option (about two rows of view lost). Trigger: a scorer who cannot
  work from numbers alone.

## From the whole-change review of 1.1 and 1.2 (2026-11-25)

Theoretical, each with its trigger; the review's measured findings were fixed the same day.

- An out row's +2 and Foul buttons do not tell a screen reader that they open the sheet and
  record nothing; sighted users get the dashed border. Trigger: a screen-reader scorer.
- A second swap with the same text ("#21 moved up" twice) leaves the live region unchanged, so it
  is not announced again. Trigger: a screen-reader user missing a second announcement.
- A swap pending when the scorer leaves Live (Book, a check, the More menu) shows at once on
  return, with no flash and no "moved up" line. Trigger: a scorer back from a check who cannot find
  a player who moved.
- The demo may use up the one-time row tip if it shares the prefs key with real games (not
  verified). Trigger: a first-time user who tried the demo and never sees the tip in a real game.
- On a phone, a fling's momentum counts toward the 2 s settle wait but not toward the 5 s
  hand-scroll hold, so a swap could scroll the list back to the top sooner than 5 s after a long
  fling. Needs a phone to check. Trigger: the list jumping to the top while the scorer is reading it.

## Recorded, not planned

- The quarter check compares team fouls too. Trigger: a second real game with a missed foul.
- Merge a stray number into the real player in Edit teams. Trigger: a stray number with more than
  about 2 plays.
- The Book CSV marks no foul-out, and that is fine (owner, 2026-11-23): the row's 5 fouls say it,
  and a reader can assume the rest. Raised by audits v0.6.0, v0.9.0 and v0.11.0 F8; don't
  re-raise it while the row shows the 5 fouls. Trigger: a scorer or the book needing the
  foul-out quarter from the file.

## Much later

- Read a roster from a photo of the book (OCR). Handwriting recognition on the phone is a
  multi-megabyte download and reads poorly.

## Done

Kept for the record of what was asked and what shipped.

- **Timeout clock: buzz and auto-close** (owner, 2026-11-24). Done in 1.0.1: a buzz at the
  warning point and at 0, and the clock closes 10 s after 0. Android only: iPhone has no
  Vibration API for web apps, and the owner wants no beep instead (2026-11-24).
- **For 1.0 (the checklist in `docs/releases/1.0-checklist.md`):**
  - ~~Opponent team stats on the live screen: their fouls (and so our bonus), their timeouts,
    their points by player number.~~ Done in 0.8: both teams on one screen, by number, in both
    CSVs and in the quarter check.
  - ~~**0.9: active lineup with substitutions.** The five on the floor sit at the top of their half
    and the bench below. A sub moves players between floor and bench, and nothing is hidden, so
    subbing is optional and a missed sub costs nothing. A fouled-out player prompts a sub.~~ Done
    in 0.9: floor solid and bench ghosted, a Sub button per team, the sub sheet's three questions,
    60 px cards so 10 players a half still fit an iPhone 13, and with 11 or more the floor stays in
    view while only the bench scrolls. Design:
    `docs/superpowers/specs/2026-11-17-active-lineup-design.md`.
  - ~~**1.0: a player stats page** (on the checklist, 2026-11-18): each player's points and fouls by
    quarter, for both teams, and a quick way to add or fix a play for a given quarter, mid-game or at
    the quarter's end.~~ Done in 0.11: Log became Book, with a Players tab (points and fouls by
    quarter for Home or Away, with Team and Score rows) and a Plays tab (the old Log). Tapping a
    quarter cell lists that player's plays there, one tap from the fix sheet, and adds a missing play
    to that quarter. A play added or re-credited after its quarter never moves anyone onto the floor.
    Later stats (rebounds, assists) would live here. Design:
    `docs/superpowers/specs/2026-11-19-player-stats-design.md`.
  - ~~**Before 1.0: back toward neutral cards** (owner, 2026-11-18, after the first real game on 0.9).~~
    Done in 0.10: the cards look the same on the floor and the bench (no ghosted bench, no "bench"
    tag, no amber Sub prompt), and the cards after the top five are one shade grayer (Home) or darker
    (Away). The top five still sit at the top of each half.
