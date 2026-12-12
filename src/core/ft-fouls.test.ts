import { describe, expect, it } from 'vitest';
import { appendEvent, newGame } from './events';
import { dismissTrips, ftTrips, openTrips } from './ft-fouls';
import type { EventType, Game, Player } from './types';

// Spec: docs/superpowers/specs/2026-12-11-ft-no-foul-design.md. Each expected value cites its
// Decided or Invariants number. Invented teams and players only.
const info = { team: 'Maple Hill', opponent: 'Cedar Run', date: '2026-12-11', homeAway: 'away' as const, coach: '', scorer: '', timer: '' };
const ours: Player[] = [{ id: 'u1', number: '1', name: 'Avery Lind', pos: '' }];
const theirs: Player[] = [{ id: 't1', number: '9', name: 'Robin Vale', pos: '' }];
const now = new Date('2026-12-11T18:00:00Z');

type Step = `${'u' | 't'} ${EventType}` | 'timeout';
/** Plays in order for one quarter: `u FOUL` is ours, `t FTM` theirs. */
function quarter(g: Game, period: number, steps: Step[], extra: object = {}): Game {
  for (const s of steps) {
    if (s === 'timeout') { g = appendEvent(g, { type: 'TIMEOUT', timeoutKind: 'full', period }, now); continue; }
    const [who, type] = s.split(' ') as ['u' | 't', EventType];
    g = appendEvent(g, { type, period, ...(who === 't' ? { side: 'them' as const, playerId: 't1' } : { playerId: 'u1' }), ...extra }, now);
  }
  return g;
}
const game = () => newGame(info, ours, now, theirs);
const open = (g: Game) => openTrips(g).map((t) => `Q${t.period} ${t.shooter} shot, ${t.fouler} owes`);

describe('ftTrips', () => {
  it('Decided 2: foul, then the free throws: explained', () => {
    expect(open(quarter(game(), 1, ['u FOUL', 't FTM', 't FTX']))).toEqual([]);
  });

  it('Decided 2: free throws, then the foul (the other order at the table): explained once the foul is in', () => {
    const before = quarter(game(), 1, ['t FG2', 't FTM', 't FTX']);
    expect(open(before)).toEqual(['Q1 them shot, us owes']);
    expect(open(quarter(before, 1, ['u FOUL']))).toEqual([]);
  });

  it('Decided 1: a foul tapped between the two shots keeps them one trip', () => {
    const g = quarter(game(), 1, ['t FG2', 't FTM', 'u FOUL', 't FTM']);
    expect(ftTrips(g).map((t) => [t.ids.length, t.needed, t.explained])).toEqual([[2, 1, 1]]);
  });

  it('Decided 2: an and-one entered foul, +2, free throw; and a timeout between foul and shots', () => {
    expect(open(quarter(game(), 1, ['u FOUL', 't FG2', 't FTM']))).toEqual([]);
    expect(open(quarter(game(), 1, ['u FOUL', 'timeout', 't FTX', 't FTX']))).toEqual([]);
  });

  it('Decided 2: a foul more than three plays before the trip does not explain it', () => {
    const g = quarter(game(), 1, ['u FOUL', 't FG2', 'u FG2', 't FG2', 't FTM']);
    expect(open(g)).toEqual(['Q1 them shot, us owes']);
    // Exactly three plays before does.
    expect(open(quarter(game(), 1, ['u FOUL', 't FG2', 'u FG2', 't FTM']))).toEqual([]);
  });

  it('Decided 2: a tech or a bench tech explains free throws; our own foul does not explain our free throws', () => {
    expect(open(quarter(game(), 1, ['u TECH', 't FTM', 't FTM']))).toEqual([]);
    expect(open(quarter(game(), 1, ['u BENCH_TECH', 't FTM', 't FTM']))).toEqual([]);
    expect(open(quarter(game(), 1, ['t FOUL', 't FTM']))).toEqual(['Q1 them shot, us owes']);
  });

  it('invariant 3: each foul explains one trip; four shots in a row need two fouls', () => {
    // Two trips, one foul: the second trip is owed one.
    const g = quarter(game(), 1, ['u FOUL', 't FTM', 't FTM', 'u FG2', 't FTM', 't FTM']);
    expect(ftTrips(g).map((t) => [t.needed, t.explained, t.open])).toEqual([[1, 1, false], [1, 0, true]]);
    const four = quarter(game(), 1, ['u FOUL', 't FTM', 't FTM', 't FTM', 't FTM']);
    expect(ftTrips(four).map((t) => [t.ids.length, t.needed, t.explained])).toEqual([[4, 2, 1]]);
    expect(open(quarter(four, 1, ['u FOUL']))).toEqual([]);
    // Three shots (a foul on a 3) need one.
    expect(open(quarter(game(), 1, ['u FOUL', 't FTM', 't FTM', 't FTX']))).toEqual([]);
  });

  it('Decided 2: a foul in another quarter explains nothing', () => {
    let g = quarter(game(), 1, ['u FOUL']);
    g = quarter(g, 2, ['t FTM', 't FTM']);
    expect(open(g)).toEqual(['Q2 them shot, us owes']);
    expect(openTrips(g, 1)).toEqual([]);
    expect(openTrips(g, 2).length).toBe(1);
  });

  it('a free throw added to a finished quarter sits at its end, so any foul of that quarter explains it', () => {
    let g = quarter(game(), 1, ['u FOUL', 't FTM', 't FG2', 'u FG2', 't FG2', 'u FG2']);
    // The second shot of the pair, added late: more than three plays after the foul, same trip in truth.
    g = quarter(g, 1, ['t FTM'], { late: true, addedLate: true });
    expect(ftTrips(g).map((t) => [t.needed, t.explained])).toEqual([[1, 1], [1, 0]]);
    // The foul is taken by the first trip; a second late shot with its own foul elsewhere in the quarter is explained.
    let h = quarter(game(), 1, ['u FOUL', 't FG2', 'u FG2', 't FG2', 'u FG2']);
    h = quarter(h, 1, ['t FTM', 't FTM'], { late: true, addedLate: true });
    expect(open(h)).toEqual([]);
  });

  it('Decided 5: nothing is asked in a game that keeps one team only; a roster for the other team is enough to ask', () => {
    let g = newGame(info, ours, now);
    g = appendEvent(g, { type: 'FTM', playerId: 'u1', period: 1 }, now);
    expect(ftTrips(g)).toEqual([]);
    // Legacy opponent points are not their plays.
    expect(ftTrips(appendEvent(g, { type: 'OPP_PTS', oppPoints: 2, period: 1 }, now))).toEqual([]);
    const both = appendEvent(game(), { type: 'FTM', playerId: 'u1', period: 1 }, now);
    expect(openTrips(both).map((t) => t.fouler)).toEqual(['them']);
  });

  it('Decided 3, invariant 6: No foul to add dismisses the trip, and only that trip; it records no play', () => {
    let g = quarter(game(), 1, ['t FG2', 't FTM', 't FTM', 'u FG2', 't FTM']);
    const [first, second] = openTrips(g);
    const after = dismissTrips(g, [first], now);
    expect(after.events).toBe(g.events);
    expect(openTrips(after).map((t) => t.ids)).toEqual([second.ids]);
    expect(ftTrips(after)[0]).toMatchObject({ dismissed: true, open: false });
    // Through a save and load, as storage keeps the game: plain JSON.
    expect(openTrips(JSON.parse(JSON.stringify(after)) as Game).length).toBe(1);
    g = dismissTrips(after, [second], now);
    expect(openTrips(g)).toEqual([]);
  });

  // Found by the code review of this change: trips were listed team by team, so the chip, which takes
  // the newest open trip, could name the wrong team when both had one in a quarter.
  it('trips of both teams come in the order they happened, so the newest open one is the last', () => {
    const g = quarter(game(), 1, ['u FG2', 't FTM', 'u FG2', 't FG2', 'u FG2', 't FG2', 'u FTM']);
    expect(openTrips(g).map((t) => t.shooter)).toEqual(['them', 'us']);
    const h = quarter(game(), 1, ['t FG2', 'u FTM', 't FG2', 'u FG2', 't FG2', 'u FG2', 't FTM']);
    expect(openTrips(h).map((t) => t.shooter)).toEqual(['us', 'them']);
  });

  it('a dismissed trip takes no foul, so a later foul still explains the trip after it (critique 5)', () => {
    let g = quarter(game(), 1, ['t FG2', 't FTM', 'u FG2', 't FTM']);
    g = dismissTrips(g, [openTrips(g)[0]], now);
    g = quarter(g, 1, ['u FOUL']);
    expect(ftTrips(g).map((t) => [t.dismissed, t.explained, t.open])).toEqual([[true, 0, false], [false, 1, false]]);
  });

  it('a trip is known by its shots: deleting the free throw takes its trip away; the others are untouched', () => {
    const g = quarter(game(), 1, ['t FG2', 't FTM', 'u FG2', 't FTM']);
    const [first, second] = openTrips(g);
    const without = { ...g, events: g.events.filter((e) => e.id !== first.ids[0]) };
    expect(openTrips(without).map((t) => t.ids)).toEqual([second.ids]);
  });

  // Invariant 4. The play order of the two 2026-12-10 games, by quarter, team and play type only
  // (we were Away, so `u` is Away). Source: the owner's Plays CSVs for that date; timeouts kept.
  it('invariant 4: the 2026-12-10 game 1 leaves three trips owed by Away (Q1, Q2, Q3); game 2 none', () => {
    let g1 = game();
    g1 = quarter(g1, 1, ['u FOUL', 't FTX', 't FTX', 'u FG2', 't FG2', 'timeout', 't FTX', 't FG2', 't FG2', 't FG2', 't FG2', 'timeout', 'u FG2', 'u FG2']);
    g1 = quarter(g1, 2, ['t FG2', 't FG2', 't FG2', 't FG2', 't FOUL', 't FG2', 't FOUL', 'u FTM', 'u FTM', 't FTM', 't FTX']);
    g1 = quarter(g1, 3, ['timeout', 't FG2', 'u FG2', 't FTX', 't FTM', 't FG2', 't FOUL', 't FG2', 'u FG3', 't FG2', 'u FG2', 't FG2']);
    g1 = quarter(g1, 4, ['u FG3', 't FOUL', 'u FTX', 'u FOUL', 'timeout', 't FG2', 't FG2', 't FG2']);
    expect(open(g1)).toEqual(['Q1 them shot, us owes', 'Q2 them shot, us owes', 'Q3 them shot, us owes']);

    let g2 = game();
    g2 = quarter(g2, 1, ['t FOUL', 't FG2', 'u FG2', 'u FG2', 'timeout', 't FG2', 'u FG3', 't FG3', 't FG3', 'timeout', 't FOUL', 'u FG2', 'u FG2', 'u FOUL', 't FTM', 't FTM']);
    g2 = quarter(g2, 2, ['t FOUL', 'u FOUL', 'timeout', 't FOUL', 'u FG2', 'u FG2', 'u FG3', 'u FG2', 'timeout', 'u FG2', 'u FOUL', 't FTM', 't FTM', 'u FG2', 'timeout', 't FG3', 'u FG2', 'u FG2']);
    g2 = quarter(g2, 3, ['u FG2', 'u FG2', 'u FG2', 'u FG2', 't FG2', 't FG2', 'timeout', 'u FOUL', 'u FG2', 'u FOUL', 'u FOUL', 't FG2', 'u FG2', 't FOUL', 'u FTX', 'u FTM', 'u FOUL', 't FTM', 't FTM']);
    g2 = quarter(g2, 4, ['t FG2', 'u FOUL', 't FTM', 't FTM', 'u FOUL', 'u FG2', 'u FG2', 'u FOUL', 'timeout', 't FTX', 't FTX', 'u FOUL', 'timeout', 't FOUL', 't FOUL', 't FOUL', 'u FG2']);
    expect(open(g2)).toEqual([]);
  });

  // The 2026-12-03 game, the same way (we were Home there, so `u` shot). Source: its Plays CSV and
  // docs/backlog.md: "Home shot 8 free throws on 4 trips and the Away side was charged 1 foul all
  // game, so at least 3 fouls are missing".
  it('invariant 4: the 2026-12-03 game is missing three Away fouls (two in Q2, one in Q3)', () => {
    let g = game();
    g = quarter(g, 1, ['t FG2', 'u FG2', 'u FG2', 'u FG2', 'timeout', 'u FG2', 'u FG2']);
    g = quarter(g, 2, ['t FG2', 'u FG2', 't FG2', 't FG2', 't FG2', 'timeout', 'u FG2', 't FG2', 't FG2', 't FG2', 'u FTM', 'u FTX', 'u FTM', 'u FTM', 't FG2', 't FG2', 't FG2']);
    g = quarter(g, 3, ['u FTM', 'u FTX', 't FOUL', 'u FTX', 'u FTX', 't FG2', 't FG2', 't FG2', 't FG2', 't FG2']);
    g = quarter(g, 4, ['t FG2', 't FG2', 't FG2', 't FG2', 'timeout', 't FG2', 't FG2', 't FG2', 't FG3', 't FG2']);
    expect(openTrips(g).map((t) => [t.period, t.fouler, t.needed - t.explained])).toEqual([[2, 'them', 2], [3, 'them', 1]]);
  });
});
