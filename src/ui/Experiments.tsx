import { useState } from 'preact/hooks';
import { loadPrefs, savePrefs, type Prefs } from '../core/storage';
import type { GameStore } from './store';
import { TEAM_COLORS, teamColor, textOn } from './team-colors';

/**
 * One team's color (1.5.1): None, then the palette, as a radio group of 44 px swatches. The chosen one
 * gets a ✓ in its own text color and a blue ring (selection, docs/colors.md).
 */
function ColorPicker({ id, label, value, onPick }: { id: string; label: string; value: string | null; onPick: (v: string | null) => void }) {
  const chosen = teamColor(value)?.id ?? null;
  const swatch = 'flex h-11 w-11 items-center justify-center rounded-lg border text-lg font-bold';
  const ring = (on: boolean) => (on ? 'ring-4 ring-sky-400' : '');
  return (
    <div class="mt-3">
      <p id={id} class="mb-2 font-semibold">{label}</p>
      <div role="radiogroup" aria-labelledby={id} class="flex flex-wrap gap-2">
        <button
          type="button"
          role="radio"
          aria-checked={chosen === null}
          aria-label="None"
          class={`${swatch} border-slate-500 bg-slate-900 text-xs text-slate-300 ${ring(chosen === null)}`}
          onClick={() => onPick(null)}
        >
          None
        </button>
        {TEAM_COLORS.map((c) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={chosen === c.id}
            aria-label={c.label}
            class={`${swatch} border-slate-500 ${ring(chosen === c.id)}`}
            style={{ backgroundColor: c.hex, color: textOn(c.hex) }}
            onClick={() => onPick(c.id)}
          >
            {chosen === c.id ? '✓' : ''}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * D15: per-device settings that may change or go away, in the prefs key of the current mode (demo or
 * real), never in the game or roster. Opened from the foot of Live's More; Back returns to Live.
 */
export function Experiments({ store }: { store: GameStore }) {
  const { storage, keys, setView } = store;
  const [prefs, setPrefs] = useState(() => loadPrefs(storage, keys));
  const save = (next: Prefs) => {
    savePrefs(storage, next, keys);
    setPrefs(next);
  };
  return (
    <main class="flex min-h-0 flex-1 flex-col">
      <header class="flex items-center gap-3 p-3">
        <button type="button" class="min-h-11 rounded-lg border border-slate-500 bg-slate-800 px-4 font-semibold" onClick={() => setView('live')}>
          Back
        </button>
        <h1 class="text-xl font-bold">Experiments</h1>
      </header>
      <div class="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
        <p class="text-slate-300">Settings on this phone only. They may change or go away.</p>
        <div class="mt-4 rounded-lg bg-slate-800 p-3">
          <p class="font-semibold">Team colors</p>
          <p class="text-sm text-slate-300">
            Colors the top of each team's half and a stripe down its side. The players' rows keep their usual colors, so red
            still means out and amber caution. Their color stays until you change it.
          </p>
          <ColorPicker id="exp-us-color" label="Our color" value={prefs.usColor} onPick={(v) => save({ ...prefs, usColor: v })} />
          <ColorPicker id="exp-them-color" label="Their color" value={prefs.themColor} onPick={(v) => save({ ...prefs, themColor: v })} />
        </div>
      </div>
    </main>
  );
}
