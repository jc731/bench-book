import { useCallback, useRef, useState } from 'preact/hooks';
import { clearGame, loadGame, saveGame } from '../core/storage';
import type { Game } from '../core/types';
import { storageKeys } from '../core/keys';
import { demoActive } from './demo';
import { applyLabeled, applyRedo, applyUndo, applyUpdate, type GameState, type Updater } from './game-state';
import { END_GUARD_MS, type Toast } from './live-logic';
import { resumeText } from './log-logic';
import { bumpUsage, pruneUsage, type UsageKind } from '../core/usage';
import type { Clock } from './clock-logic';

export type View = 'setup' | 'live' | 'log' | 'running' | 'reconcile' | 'end' | 'howto' | 'teams' | 'experiments';
export type { Toast } from './live-logic';

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => Array.from(m.keys())[i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

let shared: { storage: Storage; persistent: boolean } | null = null;

/** localStorage when reachable, else an in-memory stand-in (nothing survives a reload). */
export function getStorage(): { storage: Storage; persistent: boolean } {
  if (!shared) {
    try {
      shared = { storage: window.localStorage, persistent: true };
    } catch {
      shared = { storage: memoryStorage(), persistent: false };
    }
  }
  return shared;
}

export function useGameStore() {
  const [{ storage, persistent }] = useState(getStorage);
  // Read once: demo mode comes from the page URL, and a new keys object each render would rebuild `commit`.
  const [keys] = useState(() => storageKeys(demoActive()));
  const state = useRef<GameState>({ game: loadGame(storage, new Date(), keys), stack: [] });
  // D7: on open, drop every usage record but the saved game's.
  const pruned = useRef(false);
  if (!pruned.current) {
    pruned.current = true;
    pruneUsage(storage, keys, state.current.game?.id ?? null);
  }
  const [game, setGame] = useState<Game | null>(state.current.game);
  const [saving, setSaving] = useState(persistent);
  const [view, setView] = useState<View>(() => (state.current.game ? 'live' : 'setup'));
  const [reconcilePeriod, setReconcilePeriod] = useState<number | null>(null);
  const [reconcileReturn, setReconcileReturn] = useState<View>('live');
  // Set when End game opens the check: its Later and Save sit where the End sheet's buttons were, so a
  // second tap within END_GUARD_MS must not leave the check it was sent to.
  const [reconcileGuardUntil, setReconcileGuardUntil] = useState(0);
  const [howtoReturn, setHowtoReturn] = useState<View>('live');
  // Opening on a saved game with plays says where it left off, once.
  const [toast, setToast] = useState<Toast | null>(() => {
    const text = state.current.game ? resumeText(state.current.game) : null;
    return text ? { text, canUndo: false } : null;
  });
  const persistAsked = useRef(false);
  // D18, I7: the timeout clock is plain state, never in the game and never saved; an end time, so it keeps
  // falling while another view is open.
  const [clock, setClock] = useState<Clock | null>(null);

  // The ref is the source of truth; state only mirrors it for rendering.
  const commit = useCallback(
    (next: GameState) => {
      state.current = next;
      setGame(next.game);
      if (next.game) setSaving(persistent && saveGame(storage, next.game, keys));
    },
    [storage, persistent, keys],
  );

  /** `undoable: false` is for facts, not edits (a file was saved): no undo step and no Undo on the feedback line. */
  const update = useCallback(
    (fn: Updater, label: string, opts: { undoable?: boolean } = {}) => {
      if (!state.current.game) return;
      const undoable = opts.undoable ?? true;
      const r = applyLabeled(state.current, fn, label, new Date(), undoable);
      if (r.state === state.current) return; // no change, so no feedback either
      commit(r.state);
      setToast({ text: r.label, canUndo: undoable });
    },
    [commit],
  );

  /** A change that is neither an edit nor news (a check draft): no undo step and no feedback. */
  const quiet = useCallback(
    (fn: (g: Game, now: Date) => Game) => {
      if (!state.current.game) return;
      const next = applyUpdate(state.current, fn, '', new Date(), false);
      if (next !== state.current) commit(next);
    },
    [commit],
  );

  /** D8: counts one use against the open game; a no-op with no game. */
  const bump = useCallback(
    (kind: UsageKind) => {
      const g = state.current.game;
      if (g) bumpUsage(storage, keys, g.id, kind);
    },
    [storage, keys],
  );

  const undo = useCallback((): string | null => {
    const r = applyUndo(state.current);
    if (r.label === null) return null;
    commit(r.state);
    bump('undos');
    setToast({ text: 'Undid ' + r.label, canUndo: false, canRedo: true });
    return r.label;
  }, [commit, bump]);

  /** Steps forward over the last Undo. Offered only on the line an Undo just left, until the next edit. */
  const redo = useCallback((): string | null => {
    const r = applyRedo(state.current);
    if (r.label === null) return null;
    commit(r.state);
    bump('redos');
    setToast({ text: 'Redid ' + r.label, canUndo: true, canRedo: (r.state.redo?.length ?? 0) > 0 });
    return r.label;
  }, [commit, bump]);

  const start = useCallback(
    (g: Game) => {
      commit({ game: g, stack: [] });
      pruneUsage(storage, keys, g.id);
      setClock(null); // a timeout clock belongs to the game it was opened in
      setToast(null);
      setView('live');
      if (!persistAsked.current) {
        persistAsked.current = true;
        try {
          void navigator.storage?.persist?.();
        } catch {
          /* ignore */
        }
      }
    },
    [commit, storage, keys],
  );

  const discard = useCallback(() => {
    clearGame(storage, keys);
    pruneUsage(storage, keys, null);
    state.current = { game: null, stack: [] };
    setGame(null);
    setClock(null);
    setToast(null);
    setReconcilePeriod(null);
    setView('setup');
  }, [storage, keys]);

  /** Opens Reconcile for a period; Later and Save come back to `from`. `guard`: opened by End game (see above). */
  const openReconcile = useCallback((period: number, from: View, guard = false) => {
    setReconcilePeriod(period);
    setReconcileReturn(from);
    setReconcileGuardUntil(guard ? Date.now() + END_GUARD_MS : 0);
    setView('reconcile');
  }, []);

  /** Opens the How-to; Back returns to `from`. Only the view changes: the game and its Undo stay. */
  const openHowto = useCallback((from: View) => {
    setHowtoReturn(from);
    setView('howto');
  }, []);

  const canUndo = state.current.stack.length > 0;

  return {
    game, saving, view, setView, update, quiet, bump, undo, redo, canUndo, toast, start, discard,
    reconcilePeriod, setReconcilePeriod, reconcileReturn, reconcileGuardUntil, openReconcile, howtoReturn, openHowto,
    storage, keys, clock, setClock,
  };
}

export type GameStore = ReturnType<typeof useGameStore>;
