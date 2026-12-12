import { oppPlaysRecorded } from './derive';
import { orderedEvents, sideOf } from './events';
import type { Game, GameEvent, Side } from './types';

/** One team's free throws in a row in one quarter, and whether the other team's fouls explain them. */
export interface FtTrip {
  period: number;
  /** The team that shot. */
  shooter: Side;
  /** The team a foul would be charged to. */
  fouler: Side;
  /** The trip's free throws, in order. */
  ids: string[];
  /** Where its first shot sits among the quarter's plays, so trips of both teams sort by when they happened. */
  at: number;
  /** One foul per three shots, rounded up. */
  needed: number;
  explained: number;
  /** The scorer said there is no foul to add. */
  dismissed: boolean;
  /** Still owed a foul: not explained and not dismissed. */
  open: boolean;
}

/** How far before a trip's first free throw a foul may sit and still explain it, in plays (timeouts are not plays). */
export const FOUL_BEFORE_PLAYS = 3;
const SHOTS_PER_FOUL = 3;

const isFt = (e: GameEvent) => e.type === 'FTM' || e.type === 'FTX';
const isFoul = (e: GameEvent) => e.type === 'FOUL' || e.type === 'TECH' || e.type === 'BENCH_TECH';
const other = (s: Side): Side => (s === 'us' ? 'them' : 'us');

/**
 * Every free-throw trip in the game with the fouls that explain it (spec 2026-12-11, Decided 1-2, 5).
 * A pure read of the plays: it records nothing. Empty when the other team has neither a roster nor a play on record.
 *
 * A trip is one team's free throws with nothing between them but the other team's fouls. A foul
 * explains a trip when it is the other team's, in the same quarter, and no earlier than
 * `FOUL_BEFORE_PLAYS` plays before the trip's first shot; each foul explains one trip, earliest
 * first. A trip added to a quarter after it ended sits at the quarter's end whenever it happened,
 * so it may take any foul of that quarter.
 */
export function ftTrips(g: Game): FtTrip[] {
  // Both teams are being kept: the other team has a roster or a play. Legacy opponent points alone do not count.
  if (g.oppRoster.length === 0 && !oppPlaysRecorded(g)) return [];
  const dismissed = new Set(g.ftNoFoul ?? []);
  const byPeriod = new Map<number, GameEvent[]>();
  for (const e of orderedEvents(g)) {
    if (e.type === 'TIMEOUT' || e.type === 'OPP_PTS') continue;
    const list = byPeriod.get(e.period);
    if (list) list.push(e); else byPeriod.set(e.period, [e]);
  }
  const trips: FtTrip[] = [];
  for (const [period, plays] of [...byPeriod].sort((a, b) => a[0] - b[0])) {
    for (const shooter of ['us', 'them'] as const) {
      const fouler = other(shooter);
      const fouls = plays.map((e, i) => ({ e, i })).filter(({ e }) => isFoul(e) && sideOf(e) === fouler).map(({ i }) => i);
      const used = new Set<number>();
      let run: { start: number; shots: GameEvent[] } | null = null;
      const close = () => {
        if (!run) return;
        const { start, shots } = run;
        run = null;
        const needed = Math.ceil(shots.length / SHOTS_PER_FOUL);
        const late = shots.every((s) => s.addedLate);
        const isDismissed = shots.some((s) => dismissed.has(s.id));
        // A dismissed trip has no foul to add, so it takes none from the trips after it.
        const got = isDismissed ? [] : fouls.filter((i) => !used.has(i) && (late || i >= start - FOUL_BEFORE_PLAYS)).slice(0, needed);
        got.forEach((i) => used.add(i));
        trips.push({
          period, shooter, fouler, ids: shots.map((s) => s.id), at: start, needed, explained: got.length,
          dismissed: isDismissed, open: got.length < needed && !isDismissed,
        });
      };
      plays.forEach((e, i) => {
        if (isFt(e) && sideOf(e) === shooter) {
          if (run) run.shots.push(e); else run = { start: i, shots: [e] };
        } else if (!(isFoul(e) && sideOf(e) === fouler)) close();
      });
      close();
    }
  }
  // Built team by team; returned in the order the trips happened.
  return trips.sort((a, b) => a.period - b.period || a.at - b.at);
}

/** The trips still owed a foul, oldest first; with `period`, that quarter's only. */
export function openTrips(g: Game, period?: number): FtTrip[] {
  return ftTrips(g).filter((t) => t.open && (period === undefined || t.period === period));
}

/** Remembers "no foul to add" for these trips. Records no play. */
export function dismissTrips(g: Game, trips: FtTrip[], now: Date): Game {
  const ids = new Set([...(g.ftNoFoul ?? []), ...trips.flatMap((t) => t.ids)]);
  return { ...g, ftNoFoul: [...ids], updatedAt: now.toISOString() };
}
