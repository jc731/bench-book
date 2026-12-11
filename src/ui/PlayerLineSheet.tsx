import { useEffect } from 'preact/hooks';
import type { Game, Side } from '../core/types';
import { Sheet } from './EventSheet';
import { playerLineView } from './stats-logic';

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

// docs/colors.md: amber for caution (4 fouls), red for out, gray the rest.
const FOULS_CLASS = { ok: 'text-slate-200', warn: 'text-amber-300', out: 'font-bold text-red-300' } as const;

/**
 * A player's whole line as the paper book holds it (book audit spec, Decided 2): the marks, points
 * and fouls of each quarter, then the tallies. It records nothing. A started quarter's row opens
 * that quarter's cell sheet, where a missing mark is added or a wrong one fixed.
 */
export function PlayerLineSheet({ game, side, playerId, onQuarter, onClose }: {
  game: Game;
  side: Side;
  /** null for the No number row. */
  playerId: string | null;
  onQuarter: (period: number) => void;
  onClose: () => void;
}) {
  const v = playerLineView(game, side, playerId);
  // The row can go away under the sheet (the last No number play deleted from its cell sheet): close
  // then, so an Undo that brings the row back does not reopen a sheet nobody tapped.
  const gone = v === null;
  useEffect(() => { if (gone) onClose(); }, [gone]);
  if (!v) return null;
  const [points, fouls, tech] = v.summary.split(' · ');

  return (
    <Sheet title={v.title} onClose={onClose}>
      <p class="mb-2 font-semibold text-slate-200" data-testid="line-summary">
        {points} · <span class={FOULS_CLASS[v.foulState]}>{fouls}</span>{tech && ` · ${tech}`}
      </p>
      <ul aria-label="Quarters" class="mb-3 flex max-h-[50dvh] flex-col gap-1.5 overflow-y-auto">
        {v.quarters.map((q) => {
          const name = `${q.label}: ${q.empty ? 'no plays' : `${q.marks || 'no shots'}, ${plural(q.points, 'point')}, ${plural(q.fouls, 'foul')}`}`;
          const body = (
            <>
              <span class="w-9 shrink-0 text-sm font-semibold text-slate-300">{q.label}</span>
              <span class="min-w-0 flex-1 break-words text-lg tabular-nums" data-testid="line-marks">{q.empty ? <span class="text-slate-500">·</span> : q.marks}</span>
              <span class="w-8 shrink-0 text-right text-lg font-bold tabular-nums">{q.empty ? '' : q.points}</span>
              <span class="flex w-12 shrink-0 flex-wrap gap-0.5" aria-hidden="true">
                {Array.from({ length: q.fouls }, (_, i) => <span key={i} data-testid="foul-dot" class="h-1.5 w-1.5 rounded-full bg-slate-300" />)}
              </span>
            </>
          );
          const row = 'flex min-h-11 w-full items-center gap-2 rounded-lg border px-3 py-1 text-left';
          return (
            <li key={q.period}>
              {q.tappable ? (
                <button type="button" class={`${row} border-slate-600 bg-slate-900 active:bg-slate-700`} aria-label={name} onClick={() => onQuarter(q.period)}>
                  {body}
                  <span class="shrink-0 text-2xl leading-none text-slate-400" aria-hidden="true">›</span>
                </button>
              ) : (
                <div class={`${row} border-slate-700 text-slate-500`}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
      <p class="mb-3 font-semibold tabular-nums text-slate-200" data-testid="line-tallies">{v.tallies}</p>
      <button type="button" class="min-h-12 w-full rounded-lg bg-white font-semibold text-slate-900" onClick={onClose}>
        Done
      </button>
    </Sheet>
  );
}
