import { periodLabel } from '../core/periods';
import type { PeriodCheck } from '../core/reconcile';
import type { TimeoutState } from '../core/derive';
import type { EventType, Game, Player, Side, TimeoutKind } from '../core/types';
import type { Lineup } from '../core/lineup';
import { rosterOf, sideName } from '../core/events';
import { derive } from '../core/derive';
import { defaultOpponent } from '../core/opponent';
import { openTrips, type FtTrip } from '../core/ft-fouls';

export type TeamTag = 'Home' | 'Away';

/**
 * The name a live half's header shows above its Home/Away tag (audit 0.11.0 F3), or null for the
 * plain side name. Ours is the team name if one was typed; theirs is the opponent unless it is the
 * automatic MM-DD default, which names the game, not the team.
 */
export function halfName(g: Game, side: Side): string | null {
  const name = (side === 'us' ? g.info.team : g.info.opponent).trim();
  if (!name || (side === 'them' && name === defaultOpponent(g.info.date))) return null;
  return name;
}

export type PlayType = Extract<EventType, 'FG2' | 'FG3' | 'FTM' | 'FTX' | 'FOUL' | 'TECH'>;

const PLAY_TEXT: Record<PlayType, string> = {
  FG2: '+2',
  FG3: '+3',
  FTM: 'FT made',
  FTX: 'FT missed',
  FOUL: 'Foul',
  TECH: 'Tech foul',
};

/** The Bench sheet's button; the logged play reads `benchTechLabel(tag)`. */
export const BENCH_TECH_TEXT = 'Bench tech';
/** The Bench card's label: says it records techs, so it is not mistaken for roster editing. */
export const BENCH_CARD_TEXT = 'Bench / coach tech';

const TIMEOUT_TEXT: Record<TimeoutKind, string> = { full: 'Full', thirty: '30s', ot: 'OT' };

/**
 * The team's Sub button label (D3): `Starters` before its first play, else `Sub`. Null when there is no
 * bench to track (five players or fewer): no button.
 */
export function subButtonText(l: Lineup): string | null {
  if (!l.tracked) return null;
  return l.playedYet ? 'Sub' : 'Starters';
}

/** Who a play belongs to: `#4 (Home)`, `#14 (Away)`, or just `Away` with no player. */
export function who(p: Player | null, tag: TeamTag): string {
  return p ? `#${p.number} (${tag})` : tag;
}

/** The full name form: `#4 Player One (Home)`, `#14 (Away)` when unnamed, or just the tag with no player. */
export function namedWho(p: Player | null, tag: TeamTag): string {
  return p ? `${`#${p.number} ${p.name}`.trim()} (${tag})` : tag;
}

/** Feedback / undo label for a player entry, e.g. `#4 (Home) +2`. */
export function playLabel(type: PlayType, whoText: string): string {
  return `${whoText} ${PLAY_TEXT[type]}`;
}

export function benchTechLabel(tag: TeamTag): string {
  return `${tag} bench tech`;
}

export function playButtonText(type: PlayType): string {
  return PLAY_TEXT[type];
}

export function timeoutLabel(kind: TimeoutKind, tag: TeamTag): string {
  return `${tag} timeout (${TIMEOUT_TEXT[kind]})`;
}

export function timeoutsLeft(t: TimeoutState, kind: TimeoutKind): number {
  return t[kind].total - t[kind].used;
}

/** A timeout button: `Full: 2`. The display never goes below 0. */
export function timeoutButtonText(kind: TimeoutKind, left: number): string {
  return `${TIMEOUT_TEXT[kind]}: ${Math.max(0, left)}`;
}

const TIMEOUT_WORD: Record<TimeoutKind, string> = { full: 'full', thirty: '30-second', ot: 'OT' };

export function zeroTimeoutWarning(side: TeamTag, kind: TimeoutKind): string {
  return `${side} has no ${TIMEOUT_WORD[kind]} timeouts left. Are you sure?`;
}
export const TAKE_ANYWAY = 'Take one anyway';

export function timeoutKindText(kind: TimeoutKind): string {
  return TIMEOUT_TEXT[kind];
}

export function oppLabel(points: 1 | 2 | 3): string {
  return `Opp +${points}`;
}

export function endPeriodLabel(period: number): string {
  return `End ${periodLabel(period)}`;
}

/** The status strip's period: `Final` once the game has ended. */
export function stripPeriodText(period: number, ended: boolean): string {
  return ended ? 'Final' : periodLabel(period);
}

/** The bar's End slot: ends a quarter, opens the Q4/OT sheet that can end the game, or, once ended, opens Final. */
/** `mark` is decoration after the text, hidden from screen readers so it is not part of the button's name. */
/**
 * `tone` sets the button's color so the End slot stands apart from the rest of the bar: blue when it
 * ends a quarter, red when it can end the game (Q4 and OT), plain once the game is over.
 */
export type EndSlot = { text: string; mark?: string; opens: 'endPeriod' | 'endSheet' | 'final'; tone: 'quarter' | 'game' | 'final' };

export function endSlot(period: number, ended: boolean): EndSlot {
  if (ended) return { text: 'Final', mark: '▸', opens: 'final', tone: 'final' };
  // No "…": in the bar's narrow slot it wrapped to "End / Q4…" and read as a cut-off label (UX audit v0.6.0, F1).
  if (mayEndGame(period)) return { text: endPeriodLabel(period), opens: 'endSheet', tone: 'game' };
  return { text: endPeriodLabel(period), opens: 'endPeriod', tone: 'quarter' };
}

/**
 * A double-tap on End used to skip a quarter: End Q1–Q3 end with one tap and the next End button appears
 * in the same spot, so the second tap ended the next quarter (two reviewers, 150 ms apart). The End slot,
 * the Q4/OT sheet it opens and the bar's Undo ignore taps for this long after an End.
 */
export const END_GUARD_MS = 1000;
/** Whether an End tap at `now` counts, given the last End at `last` (null: none yet). A clock that went back counts. */
export function endTapAllowed(last: number | null, now: number): boolean {
  return last === null || now < last || now - last >= END_GUARD_MS;
}

/** Whether ending this period could end the game (after Q4 or any OT) rather than just advance. */
export function mayEndGame(period: number): boolean {
  return period >= 4;
}

/** Team fouls this many short of the bonus turn amber: the IESA bonus starts on the 5th, so amber from 4. */
export const BONUS_AT = 5;
export function teamFoulsWarn(fouls: number): boolean {
  return fouls >= BONUS_AT - 1;
}

/** The strip's badge: the team that shoots free throws. */
export function bonusText(shooter: TeamTag): string {
  return `${shooter} shoots`;
}

/** Screen-reader text for a card: `1 point`, `2 points`; `1 foul`, `3 fouls`. */
export function countText(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export interface FoulContext {
  /** The player's fouls (FOUL + TECH) and techs before this entry; null for a bench tech or a foul with no number. */
  player: { p: Player; fouls: number; techs: number } | null;
  /** Team fouls toward the bonus before this entry. */
  teamFouls: number;
  /** The fouling team. */
  tag: TeamTag;
}

/**
 * The toast for a foul entry. The one that puts a player out names them: `#22 Player One (Home) out, 5 fouls. Tell the official.`
 * (or `out, 2 techs`), and the one that puts the opponent in the bonus adds ` — bonus`.
 */
export function foulLabel(type: 'FOUL' | 'TECH' | 'BENCH_TECH', ctx: FoulContext): string {
  return foulToast(type, ctx).label;
}

/** The foul toast, and whether it is the one that puts the player out (that one takes no lineup suffix). */
export function foulToast(type: 'FOUL' | 'TECH' | 'BENCH_TECH', ctx: FoulContext): { label: string; out: boolean } {
  let label: string;
  const bonus = ctx.teamFouls + 1 === BONUS_AT;
  if (type === 'BENCH_TECH') {
    label = benchTechLabel(ctx.tag);
  } else if (!ctx.player) {
    // A foul from + Play with no number: the team's, worded like any team play (`Away Foul`).
    label = playLabel(type, who(null, ctx.tag));
  } else {
    const { p, fouls, techs } = ctx.player;
    const named = namedWho(p, ctx.tag);
    const out = fouls + 1 === 5 ? '5 fouls' : type === 'TECH' && techs + 1 === 2 ? '2 techs' : null;
    if (out) return { label: foulOutLabel(named, out, bonus), out: true };
    label = playLabel(type, who(p, ctx.tag));
  }
  return { label: bonus ? `${label} — bonus` : label, out: false };
}

/** The toast for the entry that puts a player out: `#12 Name (Home) out, 5 fouls — bonus. Tell the official.` */
export function foulOutLabel(namedWhoText: string, reason: string, bonus = false): string {
  return `${namedWhoText} out, ${reason}${bonus ? ' — bonus' : ''}. Tell the official.`;
}

/** The sub toast: `#22 (Home) in for #10` one for one, else `Home floor updated`. */
export function subLabel(g: Game, side: Side, ins: string[], outs: string[]): string {
  const tag = sideName(g, side);
  const roster = rosterOf(g, side);
  const inP = roster.find((p) => p.id === ins[0]);
  const outP = roster.find((p) => p.id === outs[0]);
  return ins.length === 1 && outs.length === 1 && inP && outP ? `${who(inP, tag)} in for #${outP.number}` : `${tag} floor updated`;
}

export interface EndChoices {
  overtime: string;
  endGame: string;
  /** The parenthetical half of endGame, drawn smaller on its own line so the button keeps its height. */
  endGameMain: string;
  endGameNote: string;
}

/** The End Q4 / End OT sheet's two choices. */
export function endChoices(period: number): EndChoices {
  const note = period > 4 ? '(no more overtime)' : '(no overtime)';
  return { overtime: 'Start overtime', endGame: `End game ${note}`, endGameMain: 'End game', endGameNote: note };
}

/**
 * Which button of the Q4/OT sheet is the main (white) one: Start overtime when the app's score is tied,
 * End game when it is not, and neither when no opponent is scored (a one-team game). Orders the choice only.
 */
export function endMain(us: number, them: number, hasOpp: boolean): 'overtime' | 'end' | null {
  if (!hasOpp) return null;
  return us === them ? 'overtime' : 'end';
}

/** The bench-tech button's text: `Tech` at zero, then `1 tech`, `2 techs`. */
export function techText(n: number): string {
  return n > 0 ? countText(n, 'tech', 'techs') : 'Tech';
}

export interface Banner {
  period: number;
  text: string;
}

/** The reconcile banner: names the oldest period still pending or unresolved, or null when none. */
export function reconcileBanner(issues: PeriodCheck[]): Banner | null {
  if (issues.length === 0) return null;
  const oldest = issues.reduce((a, b) => (b.period < a.period ? b : a));
  const label = periodLabel(oldest.period);
  const text =
    oldest.status === 'unresolved'
      ? `Check ${label} — doesn't match the book`
      : `Check ${label} — not checked against the book`;
  return { period: oldest.period, text };
}

/**
 * What was just entered, undone or redone. `canUndo` is false for facts (a file was saved) and after an
 * undo; `canRedo` is true after an undo (or a redo with more left), until the next edit replaces the toast.
 */
export type Toast = { text: string; canUndo: boolean; canRedo?: boolean };

/** The prompt chip on the feedback line: `chip` is what it shows, `text` the full prompt (its accessible name). */
export type Prompt =
  | { kind: 'foul'; trip: FtTrip; text: string; chip: string }
  | { kind: 'check'; period: number; text: string; chip: string }
  | { kind: 'export'; text: string; chip: string };

/**
 * The one feedback line on Live, Log and the check: the last entry on the left, a prompt chip on the
 * right. Neither hides the other, so deferring a check never hides what was just tapped.
 */
export type Feedback = { entry: { text: string; undoable: boolean; redoable: boolean } | null; prompt: Prompt | null };

export const NOT_EXPORTED_CHIP = 'Not exported';

/**
 * The free-throw prompt (spec 2026-12-11 ft-no-foul, Decided 3): the newest trip of the current quarter
 * still owed a foul, or null. The chip names the team that would be charged: `Away foul?`.
 */
export function foulPrompt(g: Game): Extract<Prompt, { kind: 'foul' }> | null {
  if (g.endedAt) return null;
  const open = openTrips(g, g.currentPeriod);
  const trip = open[open.length - 1];
  if (!trip) return null;
  const fouler = sideName(g, trip.fouler);
  return {
    kind: 'foul', trip, chip: `${fouler} foul?`,
    text: `${sideName(g, trip.shooter)} shot free throws with no ${fouler} foul. Add the foul?`,
  };
}

export const NO_FOUL_TO_ADD = 'No foul to add';
export const noFoulLabel = (tag: string) => `No ${tag} foul to add for those free throws`;

/** The line's two parts. The chip is the free-throw prompt, else the check prompt, else the not-exported warning. */
export function feedbackLine(
  banner: Banner | null, unexported: string | null, toast: Toast | null, tip: string | null = null,
  foul: Extract<Prompt, { kind: 'foul' }> | null = null,
): Feedback {
  const entry = toast
    ? { text: toast.text, undoable: toast.canUndo, redoable: Boolean(toast.canRedo) }
    : tip
      ? { text: tip, undoable: false, redoable: false }
      : null;
  const prompt: Prompt | null = foul ?? (banner
    ? { kind: 'check', period: banner.period, text: banner.text, chip: `Check ${periodLabel(banner.period)}` }
    : unexported
      ? { kind: 'export', text: unexported, chip: NOT_EXPORTED_CHIP }
      : null);
  return { entry, prompt };
}

export const UNDO_CLEARED_LABEL = 'Undo (history clears when the app reloads — fix plays in Book)';

/** The Undo button's accessible name when it says more than its text: disabled with plays on the board. */
export function undoAriaLabel(canUndo: boolean, hasEvents: boolean): string | undefined {
  return !canUndo && hasEvents ? UNDO_CLEARED_LABEL : undefined;
}

/** Why a player is out, for the warning on their sheet: `5 fouls` or `2 techs`; null while they can play. */
export function outReason(line: { fouls: number; techs: number } | undefined): string | null {
  if (!line) return null;
  if (line.fouls >= 5) return `${line.fouls} fouls`;
  if (line.techs >= 2) return `${line.techs} techs`;
  return null;
}

export const OUT_WARNING = 'Are you sure? This player is supposed to be out.';
export const OUT_ANYWAY = 'Enter a play anyway';

/** The + Play prompt after the play: a number credits a player (added to the roster if new). */
export const WHOSE_NUMBER = 'Whose number?';
export const NO_NUMBER = 'No number';
export const STOP_ASKING = 'Stop asking this game';
/** The way back, on that team's + Play sheet while Stop asking is on (1.4, spec 8). */
export const ASK_AGAIN = 'Ask whose number again';

/**
 * The toast for one play, worded from the game the play was applied to (`before`), so the label and the
 * applied game always share one input. A foul reads through foulToast (out and
 * bonus); anything else reads `#14 (Away) +2`.
 */
export function playToast(before: Game, side: Side, p: Player | null, type: PlayType): string {
  const tag = sideName(before, side);
  let text: string;
  if (type === 'FOUL' || type === 'TECH') {
    const d = derive(before);
    const team = side === 'us' ? d.us : d.opp;
    const line = p ? team.players.find((l) => l.playerId === p.id) : undefined;
    const player = p ? { p, fouls: line?.fouls ?? 0, techs: line?.techs ?? 0 } : null;
    const t = foulToast(type, { player, teamFouls: team.teamFoulsForBonus(before.currentPeriod), tag });
    if (t.out) return t.label;
    text = t.label;
  } else {
    text = playLabel(type, who(p, tag));
  }
  return text;
}

/**
 * How long after the play that changes a half's top five its new order shows on Live (1.3, spec §1.1):
 * the tap's flash lands first, then the rows move while the scorer is still looking. The deadline runs
 * from the first pending change; later taps, scrolls and plays do not push it back.
 */
export const SWAP_BEAT_MS = 500;
/** How long the moved rows slide from their old place to the new one (1.3, spec §1.2). None with reduced motion. */
export const SLIDE_MS = 250;

/**
 * The card order Live shows: the order last shown, kept while the scorer is tapping. Ids no longer on
 * the roster drop out; new ones go at the end, in the target's order, so a new card is never hidden.
 */
export function shownLayout(shown: string[], target: string[]): string[] {
  const now = new Set(target);
  const kept = shown.filter((id) => now.has(id));
  return [...kept, ...target.filter((id) => !kept.includes(id))];
}

// One-tap rows (1.1)

/** Two taps on the same quick button inside this window are a double tap (spec invariant 3). */
export const DOUBLE_TAP_MS = 400;
/** After an activity swap shows, taps are ignored this long so a card sliding under a finger is not hit. */
export const SWAP_GUARD_MS = 500;
/** How long a row flashes after a tap, and after a swap. */
export const FLASH_TAP_MS = 400;
export const FLASH_SWAP_MS = 1000;

export type QuickPlay = 'FG2' | 'FOUL';
export type QuickTap = { key: string; at: number };

export const ROW_TIP = 'Tap a number for 3s, free throws and fixes.';

export function quickKey(side: Side, playerId: string, type: QuickPlay): string {
  return `${side}:${playerId}:${type}`;
}

export function isDoubleTap(last: QuickTap | null, key: string, now: number): boolean {
  return last !== null && last.key === key && now - last.at < DOUBLE_TAP_MS;
}

/** A player who is out opens the sheet (with its warning) instead of recording on one tap. */
export function quickAction(line: { fouls: number; techs: number } | undefined): 'record' | 'open' {
  return outReason(line) !== null ? 'open' : 'record';
}

export function swapGuarded(swapShownAt: number | null, now: number): boolean {
  return swapShownAt !== null && now - swapShownAt < SWAP_GUARD_MS;
}

// The "more" band (1.4)

/** The band's height; the list's bottom padding equals it, so the last row scrolls clear (spec Decided 1, 4). */
export const BAND_PX = 24;
/** A row is "below" only when its bottom is more than this far under the band's top (spec Decided 2). */
export const BAND_TOLERANCE_PX = 2;

/** How many rows reach below the band's top (their bottoms, in the same coordinates as `bandTop`). */
export function moreBelow(rowBottoms: number[], bandTop: number): number {
  return rowBottoms.filter((b) => b > bandTop + BAND_TOLERANCE_PX).length;
}

/**
 * The scrollTop that puts the first row the band covers at the list's top (spec Decided 3). Row boxes and
 * `listTop` share one coordinate space (the viewport); `scrollTop` is the list's current one. With no
 * covered row it returns `scrollTop`.
 */
export function bandScrollTarget(rowTops: number[], rowBottoms: number[], bandTop: number, listTop: number, scrollTop: number): number {
  const i = rowBottoms.findIndex((b) => b > bandTop + BAND_TOLERANCE_PX);
  return i < 0 ? scrollTop : scrollTop + rowTops[i] - listTop;
}

export const bandText = (n: number): string => `⌄ ${n} more`;
export const bandLabel = (n: number): string => `${n} more players below, scroll`;

/** A band tap does nothing while a swap is pending or inside SWAP_GUARD_MS of its drawing, so it cannot race the scroll to the top. */
export function bandTapAllowed(swapPending: boolean, swapShownAt: number | null, now: number): boolean {
  return !swapPending && !swapGuarded(swapShownAt, now);
}

/** Ids in the top `top` of `after` that were not in the top `top` of `before`. */
export function movedUp(before: string[], after: string[], top: number): string[] {
  const was = new Set(before.slice(0, top));
  return after.slice(0, top).filter((id) => !was.has(id));
}

export function quickLabel(tag: TeamTag, number: string, type: QuickPlay): string {
  return `${tag} #${number}, ${type === 'FG2' ? '+2' : 'foul'}`;
}

export function numberAreaLabel(number: string, points: number, fouls: number, out: boolean): string {
  const parts = [`#${number}`, countText(points, 'point', 'points'), countText(fouls, 'foul', 'fouls')];
  if (out) parts.push('out');
  parts.push('more plays');
  return parts.join(', ');
}

export function rowGroupLabel(tag: TeamTag, number: string, onFloor: boolean): string {
  return `${tag} #${number}, ${onFloor ? 'on floor' : 'bench'}`;
}

export function movedUpText(numbers: string[]): string {
  return `${numbers.map((n) => `#${n}`).join(' and ')} moved up`;
}
