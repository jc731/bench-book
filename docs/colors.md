# Colors

The color rules for the Bench Book interface. `CLAUDE.md` points here: follow this table, and
update it with any change to the interface.

Each color has one job, so a color on screen says what kind of thing it is. Keep to these
when adding to the interface:

| Color | Means | Examples |
|---|---|---|
| **Amber** | Caution: something to look at, never "tap here" | a player at 4 fouls, the bonus, team fouls near the bonus, bench techs, a check that doesn't match (and the Book cell sheet's "check now 2 over" line), a file not saved yet, Not saving, the timeout clock's last half |
| **Red** | Out, or ends something for good | an out player (and the Book cell sheet's out line), End Q4 / OT (can end the game), Discard when the game is not exported, the timeout clock's Time |
| **Blue** (`sky`) | The action to take, links, selection, focus | End Q1–Q3, Check, Undo, Redo, Home/Away chosen (Setup, Book), the Book tab chosen, the check's open quarter tab, focused fields, a row just recorded or moved (sky-100 fill on Home, sky-900 on Away, for 400 ms after a row tap and 1 s after a swap; the fill only, never the ring) |
| **White fill** | The main button of a screen or sheet | Start game, Save, Done, Book CSV and Plays CSV (outlined instead while a quarter is Not checked, when Final's first Not checked quarter's Check is the white one; the rest stay blue), Start overtime or End game on the End Q4/OT sheet (the app's score picks; neither in a one-team game) |
| **Green** | Done and fine | Matched, Fixed, Noted, saved files, the sub sheet's count at 5 on (emerald-300 text on dark) |
| **Team color** (experiment, 1.5.1) | Which team a half belongs to, nothing else | set in Experiments for our team and theirs: it fills the half's header band (white or slate-950 text, whichever is 4.5:1 or better, tested in `src/ui/team-colors.test.ts`) and a 6 px stripe on the half's outer edge. Never on rows, rings, dots or buttons, so a red or orange team never borrows red's or amber's job there. In a colored header, team fouls near the bonus show as a slate-950 pill with amber-300 text and border instead of amber text (an amber fill vanished into a gold or orange header). Gold and orange sit near amber's hue, so on those teams the stripe can look like a caution mark at a glance: the experiment's open question. Inline styles from the palette in `src/ui/team-colors.ts`, so they add no Tailwind classes. |
| **Gray** (`slate`) | Everything else: data, ordinary buttons, neutral state | the player rows (one style; each row's +2 is filled, slate-200 with a slate-500 border on Home and slate-600 with a slate-400 border on Away, and its Foul is the word outlined, same border, transparent fill; the rows after the top five are one fill step closer to the half's background: grayer on Home (slate-100 on white), darker on Away; a player's points are small gray text, slate-600 on Home and slate-300 on Away), the Sub button, the sub sheet's "just in" tag and "longest without a play" hint, the Demo strip, the small Home/Away tag over a team name in a half header, a player's first three fouls, the bar, the `⌄ N more` band at the foot of a team's list (slate-600 text on slate-200 on Home, slate-300 on slate-900 on Away, with a short fade above it) |

Home rows are light (white) and Away rows dark, so the state colors have two sets of shades,
each kept at 3:1 or better for borders, rings and dots and 4.5:1 for text. A row's state is an
inset 2 px ring (4 fouls amber, out red) and its dots. While a row flashes (the blue job above)
the ring takes a flash shade so it keeps 3:1 on the flash fill:

| Row | Warn ring and dots (4 fouls; Tech button with techs) | Out | Warn text (team fouls near the bonus, tech count) |
|---|---|---|---|
| Dark (Away) | amber-400 | red-500 ring and dots, red-400 OUT; red-400 ring while flashing | amber-300 |
| Light (Home) | amber-600 (amber-700 on the rows after the top five, on the Tech button and while flashing: amber-600 measured 2.92:1 on slate-100 and 2.78:1 on sky-100) | red-600 ring, dots and OUT | amber-800 |

A warned row's number and points keep the row's ordinary text colors; only its ring and dots turn
amber. An out row's number and points are grayed, and its +2 and Foul have dashed borders: they
open the player's sheet and record nothing.

A status shown on a button (the amber check chip for a quarter that doesn't match, and the check's
quarter tabs, which wear the Book chip tones: emerald matched, fixed or noted, amber unresolved, slate
pending) is still a
state color: the color says what is true, and the button shape says it can be tapped.

## Contrast of the 1.1 rows

Measured 2026-11-24 with the WCAG 2.x formula from Tailwind 4's oklch values (one-off script,
not kept; no automated contrast test, by the 1.1 design). Targets: 3:1 for borders, rings and
dots, 4.5:1 for text. Row fills: Home card white, rest slate-100, flash sky-100; Away card
slate-800, rest #172033, flash sky-900.

| Pair | Home (light) | Away (dark) |
|---|---|---|
| +2 and Foul border on card / rest / flash | slate-500: 4.77 / 4.35 / 4.15 | slate-400: 5.58 / 6.19 / 3.60 |
| +2 border on its own fill | slate-500 on slate-200: 3.87 | slate-400 on slate-600: 2.88 |
| +2 fill against card / rest / flash | slate-200: 1.23 / 1.12 / 1.07 | slate-600: 1.94 / 2.15 / 1.25 |
| Amber ring on card / rest / flash | amber-600 3.19 / amber-700 4.61 / amber-700 4.40 | amber-400: 8.54 / 9.47 / 5.51 |
| Red ring on card / rest / flash | red-600: 4.76 / 4.35 / 4.15 | red-500 3.84 / 4.26, red-400 on flash 3.27 (red-500 on flash would be 2.48) |
| Points on card / rest / flash | slate-600: 7.56 / 6.90 / 6.58 | slate-300: 9.87 / 10.96 / 6.38 |

Two rows of that table read under 3:1 and neither is a failure. The Away +2 border on its own
fill (2.88) is not the button's boundary: the boundary against the row is the border, 3.60 to
6.19 on Away and 4.15 to 4.77 on Home, which clears 3:1 on every row fill, so the shade stays.
The fills alone (1.07 to 2.15) are shape, never the boundary. The lowest pass is red-400 on the
Away flash fill at 3.27, which is why the flashing out ring is red-400 and not red-500.

## Every color class in use

The list below is generated from `src/` and checked by `pnpm check`
(`scripts/color-classes.test.mjs`). When a UI change adds or removes a color class, the check fails
until this doc is updated: first the table above, if a color took on or lost a job, then the list,
with `pnpm colors:sync`. Added 2026-11-30 after the 1.1, 1.2 and 1.3 reviews each found this table
out of date.

<!-- color-classes:start (generated by `pnpm colors:sync`; do not edit by hand) -->
<details><summary>Every color class in the app (67)</summary>

```
accent-sky-400
bg-amber-400
bg-amber-600
bg-amber-700
bg-black/60
bg-emerald-700
bg-emerald-800
bg-sky-100
bg-sky-300
bg-sky-400
bg-sky-900
bg-slate-100
bg-slate-200
bg-slate-300
bg-slate-500
bg-slate-600
bg-slate-700
bg-slate-800
bg-slate-800/50
bg-slate-900
bg-slate-950
bg-white
border-amber-300
border-amber-400
border-amber-700
border-l-amber-400
border-l-amber-600
border-l-red-500
border-l-red-600
border-l-slate-400
border-l-slate-500
border-r-slate-200
border-red-400
border-red-500
border-sky-300
border-sky-400
border-slate-300
border-slate-400
border-slate-500
border-slate-600
border-slate-700
border-slate-800
border-white
from-slate-200
from-slate-900
ring-amber-400
ring-amber-600
ring-amber-700
ring-red-400
ring-red-500
ring-red-600
ring-sky-400
text-amber-300
text-amber-800
text-emerald-300
text-red-300
text-red-400
text-red-600
text-sky-300
text-slate-200
text-slate-300
text-slate-400
text-slate-500
text-slate-600
text-slate-700
text-slate-900
text-white
```

</details>
<!-- color-classes:end -->
