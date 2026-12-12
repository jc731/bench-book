import { useEffect, useRef, useState } from 'preact/hooks';
import { derive, hasOppRecord } from '../core/derive';
import { addPlayer, appendEvent, homeSide, recordSub, rosterOf, sideName } from '../core/events';
import { periodLabel } from '../core/periods';
import { lineup } from '../core/lineup';
import { endGame, endPeriod, openIssues, oppTotal, startOvertime } from '../core/reconcile';
import type { EventDraft, Player, Side, TimeoutKind } from '../core/types';
import { EventSheet, Sheet, WhoseNumberSheet } from './EventSheet';
import { SubSheet } from './SubSheet';
import { subRowText, type SubStart } from './sub-logic';
import { FeedbackLine } from './FeedbackLine';
import { FtFoulSheet, SHEET_GUARD_MS } from './FtFoulSheet';
import { dismissTrips, type FtTrip } from '../core/ft-fouls';
import { ClockBand } from './ClockBand';
import { newClock } from './clock-logic';
import { loadPrefs, savePrefs } from '../core/storage';
import { sideOrder } from './stats-logic';
import {
  BENCH_TECH_TEXT, END_GUARD_MS, TAKE_ANYWAY, halfName, endTapAllowed, namedWho, endChoices, endMain, endPeriodLabel, endSlot, feedbackLine, foulLabel, playLabel, playToast, reconcileBanner,
  outReason, subLabel, timeoutLabel, timeoutsLeft, undoAriaLabel, zeroTimeoutWarning, type PlayType, type Toast,
  ROW_TIP, isDoubleTap, quickAction, quickKey, type QuickPlay, type QuickTap,
  foulPrompt, noFoulLabel,
} from './live-logic';
import { validateRoster } from './roster';
import { QUARTER_CHECK_TEXT, checkAfterEnd, latestFinishedPeriod, notExportedText, quarterChecksAvailable } from './reconcile-logic';
import { StatusStrip } from './StatusStrip';
import { TeamHalf } from './TeamHalf';
import { teamColor } from './team-colors';
import { demoActive, resetDemo } from './demo';
import { getStorage, type GameStore } from './store';

const barBase = 'min-h-12 rounded-lg bg-slate-800 px-1 text-sm font-semibold active:bg-slate-700 disabled:opacity-40';
const bar = `${barBase} border border-slate-500`;
const opt = 'min-h-14 rounded-xl bg-slate-600 text-xl font-bold active:bg-slate-500';
// The Q4/OT sheet's main button: white fill, no colored border (docs/colors.md).
const optMain = 'min-h-14 rounded-xl bg-white text-xl font-bold text-slate-900 active:bg-slate-200';
// The End slot's color says what it ends: blue (the action color) a quarter, red the game (Q4 and OT). Final is plain.
const endTone = {
  quarter: 'border-2 border-sky-400 text-sky-300',
  game: 'border-2 border-red-500 text-red-300',
  final: 'border border-slate-500',
} as const;

type SheetKind = 'endPeriod' | 'menu' | 'bench' | 'timeoutGuard' | null;
/**
 * Whose play sheet is open: a player's card (`p`), or a team's + Play card (`p` null, no number).
 * `pair` is set after a free throw answered No number, so the second shot records without asking
 * again; the sheet closing (or any other play, which closes it) ends the pair.
 */
type Picked = { side: Side; p: Player | null; pair?: boolean };
const isFt = (t: PlayType) => t === 'FTM' || t === 'FTX';

export function Live({ store }: { store: GameStore }) {
  const { game, toast, update, undo, redo, canUndo, setView, openReconcile, openHowto } = store;
  const [picked, setPicked] = useState<Picked | null>(null);
  const [sheet, setSheet] = useState<SheetKind>(null);
  // The Bench sheet's team.
  const [benchSide, setBenchSide] = useState<Side>('us');
  // The + Play's play waiting at Whose number?, while that prompt is open.
  const [asking, setAsking] = useState<PlayType | null>(null);
  // The sub sheet's team and the player a play sheet's sub row already moved, while it is open.
  const [subbing, setSubbing] = useState<{ side: Side; start: SubStart } | null>(null);
  // The timeout tapped at zero, while its guard sheet is open.
  const [guard, setGuard] = useState<{ side: Side; kind: TimeoutKind } | null>(null);
  // The feedback present when a play sheet opened: the sheet shows only what came after it.
  const sheetOpenedWith = useRef<Toast | null>(null);
  // The last End tap (the bar's End slot or a choice on the Q4/OT sheet). For END_GUARD_MS after it the
  // End slot, the sheet's choices and backdrop, and Undo ignore taps: a double-tap must not end a second
  // quarter, choose on the sheet the first tap opened, or land on Undo. `endCooling` shows it (disabled).
  const lastEndAt = useRef<number | null>(null);
  const [endCooling, setEndCooling] = useState(false);
  useEffect(() => {
    if (!endCooling) return;
    const t = setTimeout(() => setEndCooling(false), END_GUARD_MS);
    return () => clearTimeout(t);
  }, [endCooling]);
  const endGuarded = () => !endTapAllowed(lastEndAt.current, Date.now());
  /** Runs an End action unless one ran within the guard, and starts the guard. */
  const endTap = (act: () => void) => {
    const now = Date.now();
    if (!endTapAllowed(lastEndAt.current, now)) return;
    lastEndAt.current = now;
    setEndCooling(true);
    act();
  };
  // The last row +2 or Foul, so a double tap on the same button records once (spec invariant 3).
  const lastQuick = useRef<QuickTap | null>(null);
  // Per half: whether the game's latest change was a play entered on Live for that side, so its swap
  // scrolls the list to the top. Undo and Redo clear both: their swap never scrolls (spec §1.3).
  const [scrollOnSwap, setScrollOnSwap] = useState<Record<Side, boolean>>({ us: false, them: false });
  const playedOn = (side: Side) => setScrollOnSwap((s) => (s[side] ? s : { ...s, [side]: true }));
  const undoLive = () => {
    setScrollOnSwap({ us: false, them: false });
    undo();
  };
  const redoLive = () => {
    setScrollOnSwap({ us: false, them: false });
    redo();
  };
  // 1.1: the first live screen on a device shows the row tip once, as the feedback line's entry until a
  // play replaces it. The flag is saved as soon as a game shows it, so a second game never does.
  const [tip, setTip] = useState<string | null>(() => (loadPrefs(store.storage, store.keys).rowTipShown ? null : ROW_TIP));
  useEffect(() => {
    if (tip && game) savePrefs(store.storage, { ...loadPrefs(store.storage, store.keys), rowTipShown: true }, store.keys);
  }, [Boolean(game)]);
  useEffect(() => {
    if (toast && tip) setTip(null);
  }, [toast]);
  // The free-throw prompt's sheet: the trip its chip was showing when tapped.
  const [foulFor, setFoulFor] = useState<FtTrip | null>(null);
  // Its buttons sit over the bottom bar (Undo, Book, End Q, More): for a moment after one of them closes
  // it, the bar ignores taps, so the second tap of a double tap never ends a quarter or undoes the choice.
  const [barHeld, setBarHeld] = useState(false);
  const holdBar = () => {
    setBarHeld(true);
    setTimeout(() => setBarHeld(false), SHEET_GUARD_MS);
  };
  const pick = (side: Side, p: Player | null) => {
    sheetOpenedWith.current = toast;
    setAsking(null);
    setPicked({ side, p });
  };

  if (!game) return null;
  const d = derive(game);
  const period = game.currentPeriod;
  const banner = reconcileBanner(openIssues(game));
  // A one-team game has no scored opponent: no main button on the Q4/OT sheet (spec §4).
  const endMainPick = endMain(d.usTotal, oppTotal(game), hasOppRecord(game));
  const endCh = endChoices(period);

  const add = (draft: EventDraft, label: string) => {
    playedOn(draft.side ?? 'us');
    update((g, now) => appendEvent(g, draft, now), label);
    store.bump('plays');
  };
  const teamOf = (side: Side) => (side === 'us' ? d.us : d.opp);
  // Absent means ours, so only their events carry a side.
  const sided = (side: Side): Pick<EventDraft, 'side'> => (side === 'them' ? { side: 'them' } : {});
  const lineOf = (pk: Picked) => (pk.p ? teamOf(pk.side).players.find((l) => l.playerId === pk.p!.id) : undefined);
  /** Records one play; a new player joins the roster and Stop asking is set in the same entry, so one Undo takes it all back. The toast is worded from the game the play is applied to. */
  const record = (side: Side, p: Player | null, type: PlayType, opts: { newPlayer?: boolean; stopAsking?: boolean } = {}) => {
    store.bump('plays');
    playedOn(side);
    update((g, now) => {
      let h = opts.newPlayer && p ? addPlayer(g, side, p, now) : g;
      if (opts.stopAsking) h = { ...h, noNumbers: { ...h.noNumbers, [side]: true } };
      const next = appendEvent(h, { type, ...(p ? { playerId: p.id } : {}), ...sided(side) }, now);
      return { game: next, label: playToast(g, side, p, type) };
    }, '');
  };
  /** A row's +2 or Foul: the same record() as the popup's buttons. An out player's row opens the popup and its warning instead. */
  const quick = (side: Side, p: Player, type: QuickPlay): boolean => {
    const key = quickKey(side, p.id, type);
    const now = Date.now();
    if (isDoubleTap(lastQuick.current, key, now)) return false;
    lastQuick.current = { key, at: now };
    if (quickAction(lineOf({ side, p })) === 'open') pick(side, p);
    else {
      record(side, p, type);
      // Only the one-tap path that recorded counts as quick (spec §2, invariant 6).
      store.bump('quickPlays');
    }
    return true;
  };
  const play = (type: PlayType) => {
    if (!picked) return;
    const { side, p } = picked;
    // A team's + Play asks whose number, unless the scorer chose Stop asking for that team.
    if (!p && !game.noNumbers?.[side] && !(picked.pair && isFt(type))) {
      setAsking(type);
      return;
    }
    record(side, p, type);
    if (!isFt(type)) setPicked(null);
  };
  /** From the free-throw prompt: the same foul the row's Foul button records; an out player's own sheet and its warning instead. */
  const chargeFoul = (side: Side, p: Player | null) => {
    setFoulFor(null);
    holdBar();
    if (p && quickAction(lineOf({ side, p })) === 'open') pick(side, p);
    else record(side, p, 'FOUL');
  };
  /** No foul to add: remembered on the game, undoable, no play and no plays count. */
  const noFoul = (trip: FtTrip) => {
    setFoulFor(null);
    holdBar();
    update((g, now) => ({ game: dismissTrips(g, [trip], now), label: noFoulLabel(sideName(g, trip.fouler)), keepExports: true }), '');
  };
  /** The way back from Stop asking: one undoable entry for that team only, no play and no plays count (spec 8). */
  const askAgain = () => {
    if (!picked) return;
    const { side } = picked;
    update((g) => ({ ...g, noNumbers: { ...g.noNumbers, [side]: false } }), `Asking whose number again (${sideName(game, side)})`);
  };
  /** No number / Stop asking: the team's play. A free throw goes back to the team's sheet for the pair. */
  const recordNoNumber = (stopAsking: boolean) => {
    if (!picked || !asking) return;
    record(picked.side, null, asking, { stopAsking });
    setPicked(isFt(asking) ? { ...picked, pair: true } : null);
    setAsking(null);
  };
  /** A number typed at Whose number?: credits that player, adding them to the team first if new. */
  const saveNumber = (number: string): string | null => {
    if (!picked || !asking) return null;
    const { side } = picked;
    const roster = rosterOf(game, side);
    const known = roster.find((q) => q.number.trim() === number);
    if (known && outReason(lineOf({ side, p: known }))) {
      // An out player: their own sheet, with its warning, before anything is recorded.
      setAsking(null);
      setPicked({ side, p: known });
      return null;
    }
    const p = known ?? { id: crypto.randomUUID(), number, name: '', pos: '' };
    if (!known) {
      const error = validateRoster([...roster, p])[0];
      if (error) return error;
    }
    record(side, p, asking, { newPlayer: !known });
    // A free throw goes on to that player's sheet for the second shot.
    setPicked(isFt(asking) ? { side, p } : null);
    setAsking(null);
    return null;
  };
  /**
   * One Sub per completed sub sheet; its toast is worded from the game the sub is applied to. A forgotten
   * sub (6 on, one taken off) stores only the out, but its toast names the player who came in by playing:
   * the label only, so a Book fix to their play still takes them off the floor. `lineup` reads the same pairing
   * from the replay for the card slots (D5).
   */
  const recordSubs = (side: Side, ins: string[], outs: string[]) => {
    store.bump('subs');
    update((g, now) => {
      const l = lineup(g, side);
      const shown = ins.length === 0 && outs.length === 1 && l.floor.length === 6 && l.justIn && l.justIn !== outs[0] ? [l.justIn] : ins;
      // No CSV holds the subs, so a file saved before one still matches the game.
      return { game: recordSub(g, side, ins, outs, now), label: subLabel(g, side, shown, outs), keepExports: true };
    }, '');
    setSubbing(null);
  };
  /** The play sheet's sub row, for a tracked team's player who is not out. */
  const subRowFor = (pk: Picked) => {
    if (!pk.p) return null;
    const l = lineup(game, pk.side);
    const text = l.tracked ? subRowText(l, pk.p.id, pk.p.number) : null;
    if (!text) return null;
    const id = pk.p.id;
    const start: SubStart = l.floor.includes(id) ? { out: id } : { in: id };
    return { text, onSub: () => { setPicked(null); setSubbing({ side: pk.side, start }); } };
  };
  /** D16: with the experiment on, a timeout from Live (a button or Take anyway) opens its clock. Undo leaves it (D21). */
  const takeTimeout = (side: Side, kind: TimeoutKind) => {
    add({ type: 'TIMEOUT', timeoutKind: kind, ...sided(side) }, timeoutLabel(kind, sideName(game, side)));
    if (loadPrefs(store.storage, store.keys).timeoutClock) store.setClock(newClock(kind, Date.now()));
  };
  // A timeout with none left asks first; the count shown never drops below 0.
  const timeout = (side: Side, kind: TimeoutKind) => {
    if (timeoutsLeft(teamOf(side).timeouts, kind) > 0) return takeTimeout(side, kind);
    setGuard({ side, kind });
    setSheet('timeoutGuard');
  };
  const openBench = (side: Side) => {
    setBenchSide(side);
    setSheet('bench');
  };
  const doEndPeriod = () => endTap(() => {
    update((g, now) => endPeriod(g, now), endPeriodLabel(period));
    setSheet(null);
  });
  // The period's check when it is not done (Later and Save go on to Final), else Final itself.
  const doEndGame = () => endTap(() => {
    update((g, now) => (g.endedAt ? g : endGame(g, now)), 'End game');
    setSheet(null);
    const p = checkAfterEnd(game);
    if (p === null) setView('end');
    else openReconcile(p, 'end', true);
  });
  const startOt = () => endTap(() => {
    update((g, now) => startOvertime(g, now), 'Start overtime');
    setSheet(null);
  });
  // Only opens Final; the game ends from the Q4/OT sheet or Final's End game early.
  const openEnd = () => {
    setSheet(null);
    setView('end');
  };

  const end = endSlot(period, Boolean(game.endedAt));
  const unexported = notExportedText(game, new Date());
  const line = feedbackLine(banner, unexported, toast, tip, foulPrompt(game));
  // Home light and Away dark, always. Home sits on the left unless "Our team on the left" is on
  // (Experiments), which puts ours there whether Home or Away; the strip follows the halves.
  const home = homeSide(game);
  const prefs = loadPrefs(store.storage, store.keys);
  const [left, right] = sideOrder(game, prefs.usLeft);
  const total = (side: Side) => (side === 'us' ? d.usTotal : oppTotal(game));
  // A team shoots when the other team is in the bonus: our fouls put them there, theirs put us there.
  const shoots = (side: Side) => (side === 'us' ? d.usInBonus(period) : d.oppInBonus(period));
  const benchTeam = teamOf(benchSide);

  return (
    <div class="flex min-h-0 flex-1 flex-col">
      <StatusStrip
        left={{ tag: sideName(game, left), score: total(left), shoots: shoots(left) }}
        right={{ tag: sideName(game, right), score: total(right), shoots: shoots(right) }}
        period={period}
        ended={Boolean(game.endedAt)}
      />
      <div class="grid min-h-0 flex-1 grid-cols-2">
        {[left, right].map((side) => (
          <TeamHalf
            key={side}
            side={sideName(game, side)}
            name={halfName(game, side)}
            tone={side === home ? 'light' : 'dark'}
            isUs={side === 'us'}
            teamColor={teamColor(side === 'us' ? prefs.usColor : prefs.themColor)}
            edge={side === left ? 'left' : 'right'}
            roster={rosterOf(game, side)}
            team={teamOf(side)}
            lineup={lineup(game, side)}
            settleKey={`${game.id}:${(game.subs ?? []).filter((s) => s.side === side).length}`}
            scrollOnSwap={scrollOnSwap[side]}
            period={period}
            onPick={(p) => pick(side, p)}
            onQuick={(p, type) => quick(side, p, type)}
            onTeamPlay={() => pick(side, null)}
            onBench={() => openBench(side)}
            onSub={() => setSubbing({ side, start: null })}
            onTimeout={(k) => timeout(side, k)}
          />
        ))}
      </div>

      {/* The last entry, and a chip for the check prompt or else the not-exported warning. The bar's Undo is its Undo.
          D17: while a timeout clock is open it takes this line's place; × brings the line back. */}
      {store.clock ? (
        <ClockBand clock={store.clock} setClock={store.setClock} class="shrink-0 border-t border-slate-600" />
      ) : (
        <FeedbackLine
          line={line}
          class="shrink-0 border-t border-slate-600"
          onPrompt={(p) => (p.kind === 'foul' ? setFoulFor(p.trip) : p.kind === 'check' ? openReconcile(p.period, 'live') : openEnd())}
          onRedo={redoLive}
        />
      )}

      <nav class={`space-y-2 border-t border-slate-700 bg-slate-950 p-2 pb-3 ${barHeld ? 'pointer-events-none' : ''}`}>
        <div class="grid grid-cols-4 gap-2">
          <button
            type="button"
            class={bar}
            disabled={!canUndo || endCooling}
            aria-label={undoAriaLabel(canUndo, game.events.length > 0)}
            aria-describedby={line.entry?.undoable ? 'feedback-text' : undefined}
            onClick={() => !endGuarded() && undoLive()}
          >
            Undo
          </button>
          <button type="button" class={bar} onClick={() => setView('log')}>Book</button>
          <button
            type="button"
            class={`${barBase} whitespace-nowrap ${endTone[end.tone]}`}
            data-tone={end.tone}
            disabled={endCooling}
            onClick={() => (end.opens === 'final' ? openEnd() : end.opens === 'endSheet' ? endTap(() => setSheet('endPeriod')) : doEndPeriod())}
          >
            {end.text}
            {end.mark && <span aria-hidden="true"> {end.mark}</span>}
          </button>
          <button type="button" class={bar} aria-label="More" onClick={() => setSheet('menu')}>⋯</button>
        </div>
      </nav>

      {picked && asking && (
        <WhoseNumberSheet
          play={playLabel(asking, sideName(game, picked.side))}
          onSave={saveNumber}
          onNoNumber={() => recordNoNumber(false)}
          onStopAsking={() => recordNoNumber(true)}
          onClose={() => {
            setAsking(null);
            setPicked(null);
          }}
        />
      )}
      {picked && !asking && (
        <EventSheet
          player={picked.p}
          // Titled with the team, as the toasts are: `#14 Name (Away)`, or `Away` for + Play.
          title={namedWho(picked.p, sideName(game, picked.side))}
          out={outReason(lineOf(picked))}
          toast={toast === sheetOpenedWith.current ? null : toast}
          onPlay={play}
          onUndo={undoLive}
          onRedo={redoLive}
          onClose={() => setPicked(null)}
          subRow={subRowFor(picked)}
          reserveSubRow
          onAskAgain={!picked.p && game.noNumbers?.[picked.side] ? askAgain : null}
        />
      )}
      {subbing && (
        <SubSheet
          game={game}
          side={subbing.side}
          start={subbing.start}
          onRecord={(ins, outs) => recordSubs(subbing.side, ins, outs)}
          onClose={() => setSubbing(null)}
        />
      )}
      {foulFor && (
        <FtFoulSheet
          fouler={sideName(game, foulFor.fouler)}
          shooter={sideName(game, foulFor.shooter)}
          roster={rosterOf(game, foulFor.fouler)}
          onFoul={(p) => chargeFoul(foulFor.fouler, p)}
          onOther={game.noNumbers?.[foulFor.fouler] ? undefined : () => { const side = foulFor.fouler; setFoulFor(null); pick(side, null); }}
          onNone={() => noFoul(foulFor)}
          onClose={() => setFoulFor(null)}
        />
      )}
      {sheet === 'bench' && (
        <Sheet title={`${sideName(game, benchSide)} bench`} onClose={() => setSheet(null)}>
          <p class="mb-2 text-sm text-slate-300" data-testid="bench-sheet-count">
            Bench techs this game: {benchTeam.benchTechs}
          </p>
          <button
            type="button"
            class={`${opt} w-full`}
            onClick={() => {
              const tag = sideName(game, benchSide);
              add({ type: 'BENCH_TECH', ...sided(benchSide) }, foulLabel('BENCH_TECH', { player: null, teamFouls: benchTeam.teamFoulsForBonus(period), tag }));
              setSheet(null);
            }}
          >
            {BENCH_TECH_TEXT}
          </button>
        </Sheet>
      )}
      {sheet === 'timeoutGuard' && guard && (
        <Sheet title={timeoutLabel(guard.kind, sideName(game, guard.side))} onClose={() => setSheet(null)}>
          <p class="mb-3 font-semibold text-amber-300" role="alert">{zeroTimeoutWarning(sideName(game, guard.side), guard.kind)}</p>
          <div class="grid grid-cols-2 gap-2">
            <button type="button" class="min-h-12 rounded-xl border border-slate-400 font-semibold" onClick={() => setSheet(null)}>
              Cancel
            </button>
            <button
              type="button"
              class="min-h-12 rounded-xl border-2 border-amber-400 font-semibold text-amber-300"
              onClick={() => {
                takeTimeout(guard.side, guard.kind);
                setSheet(null);
              }}
            >
              {TAKE_ANYWAY}
            </button>
          </div>
        </Sheet>
      )}
      {sheet === 'endPeriod' && (
        <Sheet title={`End ${periodLabel(period)}`} onClose={() => !endGuarded() && setSheet(null)}>
          <>
            <p class="mb-3 text-center text-lg font-semibold" data-testid="end-app-score">
              App score: Home {total(home)}, Away {total(home === 'us' ? 'them' : 'us')}
            </p>
            <div class="grid grid-cols-2 gap-2">
              <button
                type="button"
                class={`${endMainPick === 'overtime' ? optMain : `${opt} border-2 border-sky-400`} disabled:opacity-40`}
                disabled={endCooling}
                onClick={startOt}
              >
                {endCh.overtime}
              </button>
              <button
                type="button"
                class={`${endMainPick === 'end' ? optMain : `${opt} border-2 border-red-500`} leading-tight disabled:opacity-40`}
                disabled={endCooling}
                onClick={doEndGame}
              >
                <span class="block">{endCh.endGameMain}</span>{' '}
                <span class="block text-sm font-semibold">{endCh.endGameNote}</span>
              </button>
            </div>
          </>
        </Sheet>
      )}
      {sheet === 'menu' && (
        <Sheet title="More" onClose={() => setSheet(null)}>
          <button type="button" class={`${opt} w-full`} onClick={() => { setSheet(null); openHowto('live'); }}>How to use</button>
          <button type="button" class={`${opt} mt-2 w-full`} onClick={() => { setSheet(null); setView('running'); }}>Running score</button>
          {quarterChecksAvailable(game) && (
            <button type="button" class={`${opt} mt-2 w-full`} onClick={() => { setSheet(null); openReconcile(latestFinishedPeriod(game), 'live'); }}>{QUARTER_CHECK_TEXT}</button>
          )}
          <button type="button" class={`${opt} mt-2 w-full`} onClick={() => { setSheet(null); setView('teams'); }}>Edit teams</button>
          <button type="button" class={`${opt} mt-2 w-full`} onClick={openEnd}>Final / export</button>
          <button type="button" class={`${opt} mt-2 w-full`} onClick={() => { setSheet(null); setView('setup'); }}>New game</button>
          {demoActive() && (
            <button
              type="button"
              class={`${opt} mt-2 w-full`}
              onClick={() => { setSheet(null); resetDemo(getStorage().storage); store.discard(); }}
            >
              Reset demo
            </button>
          )}
          {/* D15: the foot of More, gray and smaller: per-device settings, not part of a game. */}
          <button
            type="button"
            class="mt-3 min-h-11 w-full rounded-lg border border-slate-600 text-sm font-semibold text-slate-300 active:bg-slate-700"
            onClick={() => { setSheet(null); setView('experiments'); }}
          >
            Experiments
          </button>
        </Sheet>
      )}
    </div>
  );
}
