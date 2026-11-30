# 1.4: "⌄ 8 more" at the foot of a long list, and two small fixes (design, 2026-11-30)

## Intent

Audits v0.9.0 and v0.11.0 found that with more players than fit, the cut-off row at the foot of a
team's list "looks like a glitch" and nothing says the list scrolls. 1.1 added a 16 px fade and ruled
out an "N more" counter; that fade does not fix it. On an iPhone 13 in Safari about 5½ rows show (9 on
a Pixel 10 Pro), so the first outside scorers on iPhones meet a scrolling list with any roster of six
or more. Owner (2026-11-30): "minor and should be (hopefully) pretty minimalistic. run through a few
UX/UI personas to get it nailed."

## The persona pass (2026-11-30)

Three personas (a first-time parent scorer on an iPhone, a weekly experienced scorer on Android, an
accessibility-minded designer) judged four versions of a 13-a-side Q1 screen: today's fade, a ⌄
chevron strip, a "⌄ 8 more" strip, and an always-on scroll bar (mockups kept out of the repo; they
were injected into the real app for screenshots only).

- All three: today's fade reads as a glitch; only someone who already knows would scroll.
- All three ranked "⌄ 8 more" first (plain words and a count), the chevron second (clear, vague), the
  bar third (faint on both halves, unlabeled), today last.
- All three asked for the same changes: make it tappable (a tap scrolls down a page) and raise its
  contrast, especially on the dark half.
- The shared risk: a strip under the list takes height, so the cut-off row becomes a sliver that looks
  more broken and invites a mis-tap.

Owner: "chevron + count i like."

## Approaches

- A. Today's fade. Rejected by every persona.
- B. A strip **under** the list. Costs 18 px of list, leaves a sliver row.
- C. **A band laid over the foot of the list (chosen).** Same words, no height lost: it covers the
  part of the cut-off row that is already faded and only half tappable, so it also stops a mis-tap on
  a half-hidden +2 or Foul.

## Decided

1. Each half's list ends in a **band**, 24 px tall (the WCAG 2.5.8 minimum target, and the least
   it can cover), laid over the foot of the list in the half's
   own background, with a short fade above it so rows do not end at a hard edge. It replaces today's
   16 px fade.
2. The band reads **`⌄ N more`**, N being the rows whose bottom edge is **more than 2 px** below the
   band's top (the tolerance keeps sub-pixel and rubber-band scrolling from flickering it). N is
   recomputed on the list's scroll and resize and whenever the drawn order changes (a swap, a sub, the
   swap's scroll back to the top). The band shows exactly when N > 0. No "All shown" marker (one persona asked; my
   call: with nothing below there is nothing to say).
3. The band is a **button**. A tap scrolls the list down so that the row the band was covering
   becomes the top row (one view less one row, keeping an anchor in sight), smoothly, or at once with
   reduced motion. While a swap is pending on that half, or within `SWAP_GUARD_MS` after it is drawn,
   a band tap does nothing, so it cannot race the swap's scroll back to the top. Its accessible name is
   `N more players below, scroll`. It is not a play: it records nothing.
4. The list's bottom padding equals the band's height, so at the end of the list the last row scrolls
   clear of it and N reaches 0. A row partly under the band stays tappable on its visible part: the
   band covers only its own 24 px.
5. Text at least 4.5:1 against the band on both halves; the band's colors are recorded in
   `docs/colors.md` (gray: the rest), which the color check enforces.
6. The How-to's sentence on the list scrolling mentions the band.

This reverses the 1.1 design's "No 'N more' counter" line, on the persona evidence above.

## Two small fixes

7. **Setup says the first five start.** One line of helper text under each roster on Setup: `The
   first five start. Change them with Starters before the first play.` (Today only the How-to says
   it; audit v0.9.0.)
8. **A way back from "Stop asking this game".** While it is on for a team, that team's + Play sheet
   shows a secondary button, `Ask whose number again`. A tap turns asking back on for that team only,
   as its own undoable entry (feedback line `Asking whose number again (Home)`), recording no play and
   bumping no Usage count but `taps`; the next + Play asks Whose number? again. (Today it can only be undone right away;
   audit v0.9.0.)

## Not built, with the reason

- **"Full: 3" gets "left".** In overtime three timeout buttons share a half at about 58 px each, and
  "OT: 1 left" needs about 80 px. The How-to and the buttons' accessible names already say "left".
  Trigger: a scorer who reads the count as timeouts used.
- **Two Save buttons on the check with a play open** (audit v0.9.0 F8). Since the fix panel became a
  sheet over a dimmed backdrop, the check's Save sits under the dimming and a tap there only closes
  the sheet. Resolved; no change.
- **The bonus and amber team fouls in the How-to.** Already explained (the "Reading the screen"
  section).

## Invariants (each a test)

1. 13 players a side at 390 × 664: both halves show the band, and N equals the rows whose bottom is
   more than 2 px below the band's top (computed from the rows' boxes in the test).
2. A band tap raises scrollTop so the previously covered row is the top visible row, and leaves the
   score, the plays and the Usage `plays` count unchanged.
3. Scrolled to the end, the band is hidden and the last row is fully visible.
4. 5 players a side: no band on either half.
5. The band's text is at least 4.5:1 against its background on both halves (the e2e contrast helper).
6. The band's accessible name is `N more players below, scroll` with the current N.
7. With reduced motion, a band tap scrolls with `behavior: 'auto'`.
8. After a bench +2 that swaps, once the list is back at the top, N equals the rows below at
   scrollTop 0; a band tap inside the swap's guard window leaves scrollTop unchanged.
9. A tap on the visible part of a row partly under the band records that row's play.
10. At 320 px wide, `⌄ 13 more` fits on one line in the band.
11. Stop asking, then `Ask whose number again` on that team's + Play sheet: the next + Play shows
    Whose number?; the other team's setting is unchanged; Undo puts Stop asking back; `plays` is
    unchanged.
12. Setup shows the first-five line under each roster.

Considered and dropped (critique, 2026-11-30): keeping only a stronger 1.1 fade (every persona read
the fade as a glitch); snapping the list to whole rows (more machinery than the problem needs).
