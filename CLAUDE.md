# Bench Book: project instructions

Process rules for working in this repo. For what the app is, see `README.md`.

This file also loads into the blind `ux-persona` agent during `/ux-audit`, so it holds process
rules only: no button names, screen names or flows. `scripts/claude-md-wall.test.mjs` (run by
`pnpm check`) fails if a known UI label appears here.

## Versions and phases

The product is built in phases, called **Phase 1/2/3**. Version numbers follow them.
"v1" does not name the current build; "1.0" only ever means a version number.

| Version | Means | When |
|---|---|---|
| **0.x** | Phase 1 on the way to 1.0 | done |
| **1.0** | Phase 1 for any scorer: a scorer who keeps both teams can use it beside the paper book | released 2026-11-24; its checklist is `docs/releases/1.0-checklist.md` |
| 1.x minors | features within Phase 1; the backlog is `docs/backlog.md` | as they land |
| **2.0** | Phase 2: update the book after each quarter, from the app | major bump when the owner declares it |
| **3.0** | Phase 3: the app replaces the book | major bump when the owner declares it |

## Claude owns versioning

- When user-visible work lands, add a bullet under `## [Unreleased]` in `CHANGELOG.md`.
  Keep the headings exactly `## [Unreleased]` and `## [X.Y.Z] - YYYY-MM-DD`, and every
  entry a `- ` bullet. A release script parses them. `CHANGELOG.md` follows Keep a Changelog.
- When a batch is done, release with `pnpm release <patch|minor|major>`. Never hand-edit
  `version` in `package.json`. Minor for a batch of fixes or features, patch for a single bug
  fix, major only when the owner declares a phase milestone. An experimental feature (an
  opt-in setting, off by default) ships as a patch; moving it out of experimental, on by
  default or no longer a setting, is a minor (owner, 2026-12-04).
- `pnpm release` refuses unless it is on `master` with a clean tree, then runs `pnpm check`, the
  e2e suite and `pnpm howto:shots` before it bumps, moves the Unreleased bullets, commits and
  tags. It never pushes. Pushing deploys to Netlify, so do not push without the owner's
  go-ahead.

## UX audit cadence

Run the first-time-user audit (`/ux-audit`, from a fresh session started in the repo) at each
new phase, and after any minor that changes how plays are entered (one run can cover several
such minors). Before a run, check that the scenario's expected lineup in
`docs/ux-audit/scenario.md` still follows the app's current lineup rules.

## Commands

- `pnpm check`: the per-commit gate (astro check, tsc, and the unit tests in `src/` and
  `scripts/`).
- `pnpm test:e2e`: the scripted game in a real browser. Run it for any change to `e2e/` or
  the interface.
- `pnpm release <patch|minor|major>`: cut a release.
- `pnpm colors:sync`: rewrites the generated class list at the end of `docs/colors.md` from
  `src/`. Run it after the table above that list says what a new or changed color is for.
- `pnpm howto:shots`: refreshes `public/howto/*.png` from the full-game fixture. `pnpm release`
  runs it and commits the images. It writes only its own four filenames, so a hand-made image
  gets a new filename, is referenced from `src/ui/howto-content.ts`, and needs the screenshot
  map in `src/ui/howto-content.test.ts` updated.

## Style

- Colors have one job each (amber caution, red out, blue action, white main button, green done,
  gray the rest). `docs/colors.md` holds the table: update it with any color change, then run
  `pnpm colors:sync`. `pnpm check` fails while the doc's class list and `src/` differ; the
  table's meanings are not checked.
- US English in all prose, comments, commit messages and `CHANGELOG.md`.
- Players are referred to gender-neutrally everywhere (copy, docs, specs, tests, persona and
  scenario files): "they", "the player", "junior high basketball". Leave quoted material and past
  audit run records as they are.
- Commit messages carry no Claude or Anthropic attribution trailer.
- Test data uses invented names only. The repo is public.
