import { storageKeys, type StorageKeys } from './keys';
import type { Game, Player } from './types';

/** The real keys; every load/save/clear takes the keys of the current mode (`storageKeys(demo)`) and defaults to these. */
const REAL = storageKeys(false);
export const GAME_KEY = REAL.game;
export const ROSTER_KEY = REAL.roster;
export const PREFS_KEY = REAL.prefs;
export const GAME_TTL_MS = 72 * 60 * 60 * 1000;

const HOUR_MS = 60 * 60 * 1000;

export function safeRemove(s: Storage, key: string): void {
  try {
    s.removeItem(key);
  } catch {
    // Storage unavailable (e.g. Safari private mode): nothing to clear.
  }
}

export function safeRead(s: Storage, key: string): string | null {
  try {
    return s.getItem(key);
  } catch {
    return null;
  }
}

export function safeWrite(s: Storage, key: string, value: unknown): boolean {
  try {
    s.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/**
 * Brings a stored game up to the current shape. Games saved before per-file export tracking carry
 * a single `exportedAt`, which was set by either button; it is read as both files saved, since the
 * old screen called that game exported. Games saved before 0.9 have no `subs`; it stays absent, and
 * readers (`lineup`) treat absent as no subs.
 */
export function migrateGame(g: Game): Game {
  return migrateOppRoster(migrateChecks(migrateExport(g)));
}

/** Games saved before 0.8 have no opponent roster. */
function migrateOppRoster(g: Game): Game {
  return Array.isArray(g.oppRoster) ? g : { ...g, oppRoster: [] };
}

function migrateExport(g: Game): Game {
  const legacy = g as Game & { exportedAt?: unknown };
  if (legacy.exportedAt === undefined) return g;
  const { exportedAt, ...rest } = legacy;
  if (typeof exportedAt !== 'string' || rest.exported) return rest;
  return { ...rest, exported: { book: exportedAt, plays: exportedAt } };
}

/**
 * Checks saved before 0.3 typed points scored IN the quarter (`bookUs`/`bookOpp`); checks now type the
 * game total. The old numbers mean something else, so they are dropped and those quarters read Not
 * checked again; notes stay. Drafts from then (no `appSpanAtOpen`) are dropped the same way.
 */
function migrateChecks(g: Game): Game {
  const legacyRec = (p: object) => 'bookUs' in p || 'bookOpp' in p;
  const oldPeriods = g.periods.some(legacyRec);
  const drafts = g.checkDrafts ?? {};
  const oldDrafts = Object.values(drafts).some((d) => typeof (d as { appSpanAtOpen?: unknown }).appSpanAtOpen !== 'number');
  if (!oldPeriods && !oldDrafts) return g;
  const periods = g.periods.map((p) => {
    if (!legacyRec(p)) return p;
    const { bookUs: _u, bookOpp: _o, ...rest } = p as typeof p & { bookUs?: unknown; bookOpp?: unknown };
    return { ...rest, bookUsTotal: null, bookOppTotal: null, hadMismatch: false };
  });
  const { checkDrafts: _d, ...rest } = g;
  return { ...rest, periods, ...(oldDrafts || !g.checkDrafts ? {} : { checkDrafts: g.checkDrafts }) };
}

export function loadGame(s: Storage, now: Date, keys: StorageKeys = REAL): Game | null {
  const raw = safeRead(s, keys.game);
  if (raw === null) return null;
  let game: Game | null = null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null && (parsed as Game).version === 1) {
      game = parsed as Game;
    }
  } catch {
    game = null;
  }
  const updated = game ? Date.parse(game.updatedAt) : NaN;
  if (!game || Number.isNaN(updated) || now.getTime() - updated > GAME_TTL_MS) {
    safeRemove(s, keys.game);
    return null;
  }
  return migrateGame(game);
}

export function saveGame(s: Storage, g: Game, keys: StorageKeys = REAL): boolean {
  return safeWrite(s, keys.game, g);
}

export function clearGame(s: Storage, keys: StorageKeys = REAL): void {
  safeRemove(s, keys.game);
}

function isPlayer(p: unknown): p is Player {
  if (typeof p !== 'object' || p === null) return false;
  const o = p as Record<string, unknown>;
  return typeof o.id === 'string' && typeof o.number === 'string' && typeof o.name === 'string';
}

export function loadRoster(s: Storage, keys: StorageKeys = REAL): Player[] {
  const raw = safeRead(s, keys.roster);
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.every(isPlayer) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRoster(s: Storage, r: Player[], keys: StorageKeys = REAL): boolean {
  return safeWrite(s, keys.roster, r);
}

export function clearRoster(s: Storage, keys: StorageKeys = REAL): void {
  safeRemove(s, keys.roster);
}

export interface Prefs {
  trackOpponentTaps: boolean;
  /** D15: the Experiments page's Timeout clock, off by default. Prefs saved before 0.10 lack it and read off. */
  timeoutClock: boolean;
  /** Our team's half on the left of Live (and first in the Book), whether Home or Away. Off: Home left. */
  usLeft: boolean;
  /** 1.1: the one-time row tip (ROW_TIP) has been shown. */
  rowTipShown: boolean;
  /** Team colors experiment (1.5.1): a color id for our half and theirs, or null for none (today's look). */
  usColor: string | null;
  themColor: string | null;
}

/** Each field is read on its own, so a missing or wrong-typed one falls back without dropping the others. */
export function loadPrefs(s: Storage, keys: StorageKeys = REAL): Prefs {
  const fallback: Prefs = { trackOpponentTaps: false, timeoutClock: false, usLeft: false, rowTipShown: false, usColor: null, themColor: null };
  const raw = safeRead(s, keys.prefs);
  if (raw === null) return fallback;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    const flag = (k: 'trackOpponentTaps' | 'timeoutClock' | 'usLeft' | 'rowTipShown') =>
      (typeof parsed?.[k] === 'boolean' ? (parsed[k] as boolean) : fallback[k]);
    // Any string is kept; the UI treats an id not in the palette as no color (teamColor).
    const color = (k: 'usColor' | 'themColor') => (typeof parsed?.[k] === 'string' ? (parsed[k] as string) : null);
    return {
      trackOpponentTaps: flag('trackOpponentTaps'), timeoutClock: flag('timeoutClock'), usLeft: flag('usLeft'), rowTipShown: flag('rowTipShown'),
      usColor: color('usColor'), themColor: color('themColor'),
    };
  } catch {
    return fallback;
  }
}

export function savePrefs(s: Storage, p: Prefs, keys: StorageKeys = REAL): boolean {
  return safeWrite(s, keys.prefs, p);
}

export function hoursUntilPurge(g: Game, now: Date): number {
  const ms = Date.parse(g.updatedAt) + GAME_TTL_MS - now.getTime();
  return Math.max(0, ms / HOUR_MS);
}
