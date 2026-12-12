import { useRef } from 'preact/hooks';
import type { Player } from '../core/types';
import { Sheet } from './EventSheet';
import { NO_FOUL_TO_ADD, NO_NUMBER } from './live-logic';

/** How long the sheet's buttons ignore taps after it opens, and the bar after it closes: a double tap's reach. */
export const SHEET_GUARD_MS = 400;

const btn = 'min-h-12 min-w-0 truncate rounded-xl bg-slate-600 px-3 text-left text-lg font-bold active:bg-slate-500';

/**
 * The free-throw prompt's sheet (spec 2026-12-11 ft-no-foul, Decided 3): whose foul sent the other
 * team to the line. A number or No number records an ordinary foul; No foul to add stops the asking
 * for that trip. The sheet itself records nothing.
 */
export function FtFoulSheet({ fouler, shooter, roster, onFoul, onOther, onNone, onClose }: {
  /** The team to charge and the team that shot, as tags (`Away`, `Home`). */
  fouler: string;
  shooter: string;
  roster: Player[];
  /** null is No number. */
  onFoul: (p: Player | null) => void;
  /** A player not listed: the team's own play sheet, which asks for the number. Absent when that team has Stop asking on (it would not ask). */
  onOther?: () => void;
  onNone: () => void;
  onClose: () => void;
}) {
  // The sheet opens under the finger that tapped the chip: a second tap of a double tap must not pick
  // whatever button landed there, so its buttons ignore taps for a moment after it opens.
  // Stamped at the first render, not in an effect: a tap can arrive before an effect has run.
  const openedAt = useRef(Date.now());
  const ready = (fn: () => void) => () => { if (Date.now() - openedAt.current >= SHEET_GUARD_MS) fn(); };

  return (
    <Sheet title={`${fouler} foul?`} onClose={onClose}>
      <p class="mb-3 text-sm text-slate-300">{shooter} shot free throws with no {fouler} foul. Who fouled?</p>
      <div class="grid max-h-[50dvh] grid-cols-2 gap-2 overflow-y-auto">
        {roster.map((p) => (
          <button key={p.id} type="button" class={btn} onClick={ready(() => onFoul(p))}>
            #{p.number} {p.name}
          </button>
        ))}
        <button type="button" class={btn} onClick={ready(() => onFoul(null))}>
          {NO_NUMBER}
        </button>
        {onOther && (
          <button type="button" class={btn} onClick={ready(onOther)}>
            Another number
          </button>
        )}
      </div>
      <button type="button" class="mt-3 min-h-12 w-full rounded-xl border border-slate-400 font-semibold" onClick={ready(onNone)}>
        {NO_FOUL_TO_ADD}
      </button>
    </Sheet>
  );
}
