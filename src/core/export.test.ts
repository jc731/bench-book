import { describe, expect, test } from 'vitest';
import { bookCsv } from './export-book';
import { exportFilename, playsCsv } from './export-plays';
import { usageCsv, usageFilename, ZERO_USAGE } from './usage';
import { appendEvent, editEvent, insertEventBefore, newGame, orderedEvents } from './events';
import { derive, hasOppRecord, oppPlaysRecorded, oppPointsRecorded } from './derive';
import { saveReconcile } from './reconcile';
import type { EventDraft, Game, GameInfo, Player } from './types';

const info: GameInfo = {
  team: 'Team A', opponent: "St. Mary's", date: '2026-11-14', homeAway: 'home',
  coach: 'Coach One', scorer: 'Scorer One', timer: 'Timer One',
};
const roster: Player[] = [
  { id: 'p0', number: '0', name: 'Player Zero', pos: 'G' },
  { id: 'p00', number: '00', name: 'Player Double', pos: 'F' },
  { id: 'p4', number: '4', name: 'Player Four', pos: 'C' },
];
const now = new Date('2026-11-14T10:00:00Z');
const game = (): Game => newGame(info, roster, now);
function add(g: Game, period: number, ...ds: EventDraft[]): Game {
  return ds.reduce((a, d) => appendEvent(a, { ...d, period }, now), g);
}

// Minimal RFC 4180 reader (strips the BOM) so tests assert on cells, not substrings.
function parse(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let q = false;
  const s = csv.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"' && s[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\r' && s[i + 1] === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; i++; }
    else cur += c;
  }
  row.push(cur);
  rows.push(row);
  return rows;
}
const rowOf = (rows: string[][], first: string, after = 0) =>
  rows.slice(after).find((r) => r[0] === first)!;
const scoreRow = (rows: string[][], first: string) =>
  rowOf(rows, first, rows.findIndex((r) => r[0].startsWith('Score by period')));
const withName = (g: Game, id: string, name: string): Game => ({
  ...g, roster: g.roster.map((p) => (p.id === id ? { ...p, name } : p)),
});

function sample(): Game {
  let g = add(game(), 1,
    { type: 'FG2', playerId: 'p4' }, { type: 'FG2', playerId: 'p4' },
    { type: 'FTM', playerId: 'p4' }, { type: 'FTX', playerId: 'p4' });
  g = add(g, 1, { type: 'FG3', playerId: 'p00' }, { type: 'OPP_PTS', oppPoints: 2 });
  return g;
}

describe('bookCsv', () => {
  test('keeps #00 distinct from #0 as separate player rows', () => {
    const rows = parse(bookCsv(sample()));
    const head = rows.findIndex((r) => r[0] === 'POS');
    const nos = rows.slice(head + 1, head + 4).map((r) => r[2]);
    expect(nos).toEqual(['#0', '#00', '#4']);
  });

  test('period marks cell is "2 2 FT 0" and TEAM TOTALS TP equals usTotal', () => {
    const g = sample();
    const rows = parse(bookCsv(g));
    const head = rows.find((r) => r[0] === 'POS')!;
    const p4 = rows.find((r) => r[2] === '#4')!;
    expect(p4[head.indexOf('Q1')]).toBe('2 2 FT 0');
    expect(p4[head.indexOf('Q2')]).toBe('');
    const tot = rowOf(rows, 'TEAM TOTALS');
    expect(tot[head.indexOf('TP')]).toBe(String(derive(g).usTotal));
    expect(tot[head.indexOf('TP')]).toBe('8');
    expect(tot[head.indexOf("2'S")]).toBe('2');
  });

  test('score by period is the running score, as the book keeps it: typed totals as-is, estimates starred', () => {
    let g = { ...sample(), trackOpponentTaps: true }; // app Q1 = 8, opp tap Q1 = 2
    g = saveReconcile(g, 1, 8, 5, '', now);
    let rows = parse(bookCsv(g));
    expect(rows.find((r) => r[0].startsWith('Score by period'))![0]).toBe('Score by period (running score after each)');
    expect(rowOf(rows, '', rows.findIndex((r) => r[0].startsWith('Score by period'))).slice(1, 6)).toEqual(['Q1', 'Q2', 'Q3', 'Q4', 'Final']);
    expect(scoreRow(rows, 'Team A').slice(1, 6)).toEqual(['8', '8*', '8*', '8*', '8*']);
    expect(scoreRow(rows, "St. Mary's").slice(1, 6)).toEqual(['5', '5*', '5*', '5*', '5*']);
    for (const p of [2, 3, 4]) g = saveReconcile(g, p, 8, 5, '', now);
    rows = parse(bookCsv(g));
    expect(scoreRow(rows, 'Team A').slice(1, 6)).toEqual(['8', '8', '8', '8', '8']);
    expect(scoreRow(rows, "St. Mary's").slice(1, 6)).toEqual(['5', '5', '5', '5', '5']);
  });

  test('an estimate builds on the last typed total, so it never runs backward', () => {
    let g = { ...sample(), trackOpponentTaps: true }; // app Q1 = 8
    g = saveReconcile(g, 1, 12, null, 'ref', now); // the book says 12
    g = add(g, 2, { type: 'FG2', playerId: 'p4' }); // app scores 2 in Q2
    const us = scoreRow(parse(bookCsv(g)), 'Team A');
    expect(us.slice(1, 6)).toEqual(['12', '14*', '14*', '14*', '14*']);
  });

  test('an opponent row typed in every period carries no star', () => {
    let g = { ...sample(), trackOpponentTaps: true }; // opp tap Q1 = 2
    for (const p of [1, 2, 3, 4]) g = saveReconcile(g, p, null, 2, '', now);
    expect(scoreRow(parse(bookCsv(g)), "St. Mary's").slice(1, 6)).toEqual(['2', '2', '2', '2', '2']);
    // Clearing one period's box brings the star back on that cell; Q4 is still typed, so Final is not starred.
    g = saveReconcile(g, 3, null, null, '', now);
    expect(scoreRow(parse(bookCsv(g)), "St. Mary's").slice(1, 6)).toEqual(['2', '2', '2*', '2', '2']);
    g = saveReconcile(g, 4, null, null, '', now);
    expect(scoreRow(parse(bookCsv(g)), "St. Mary's").slice(1, 6)).toEqual(['2', '2', '2*', '2*', '2*']);
  });

  test('with taps off, an opponent period nobody entered prints blank; an entered one still prints', () => {
    // Nothing recorded for them (keyed on oppPointsRecorded, not the taps switch), so there is no figure to estimate from.
    const g = saveReconcile(add(game(), 1, { type: 'FG2', playerId: 'p4' }), 1, 8, null, '', now);
    expect(scoreRow(parse(bookCsv(g)), "St. Mary's").slice(1, 6)).toEqual(['', '', '', '', '']);
    const h = saveReconcile(g, 2, 8, 7, '', now);
    expect(scoreRow(parse(bookCsv(h)), "St. Mary's").slice(1, 6)).toEqual(['', '7', '', '', '']);
  });

  test('OT columns appear only when currentPeriod > 4', () => {
    const g = { ...sample(), currentPeriod: 5 };
    const rows = parse(bookCsv(g));
    expect(rows.find((r) => r[0] === 'POS')!).toContain('OT1');
    expect(parse(bookCsv(sample())).find((r) => r[0] === 'POS')!).not.toContain('OT1');
  });

  test('an unresolved period shows "unresolved" and its diff; taps vs opp book both listed', () => {
    const g = saveReconcile(sample(), 1, 10, 4, '', now); // app 8, book 10
    const rows = parse(bookCsv(g));
    const rec = rows.findIndex((r) => r[0] === 'Reconcile');
    expect(rows[rec + 1]).toEqual([
      'Period', 'Book total', 'App total', 'Compared', 'Book', 'App', 'Diff', 'Status', 'Opp book total', 'Opp taps', 'Note',
    ]);
    expect(rows[rec + 2]).toEqual(['Q1', '10', '8', 'Q1', '10', '8', '2', 'unresolved', '4', '2', '']);
    expect(rows[rec + 3]).toEqual(['Q2', '', '8', 'Q2', '', '0', '', 'pending', '', '0', '']);
    // Q2 skipped: Q3's check covers both, and says so.
    const h = saveReconcile(add(g, 3, { type: 'FG2', playerId: 'p4' }), 3, 12, null, '', now);
    const r3 = parse(bookCsv(h));
    expect(r3[r3.findIndex((r) => r[0] === 'Reconcile') + 4].slice(0, 8)).toEqual(['Q3', '12', '10', 'Q2–Q3', '2', '2', '0', 'matched']);
  });

  test('fouls, bench techs and timeouts blocks', () => {
    let g = add(game(), 2, { type: 'FOUL', playerId: 'p4' }, { type: 'BENCH_TECH' },
      { type: 'TIMEOUT', timeoutKind: 'full' });
    g = withName(g, 'p4', 'O"Neil, Jr.');
    const rows = parse(bookCsv(g));
    expect(rows.filter((r) => r[0] === 'Team fouls').map((r) => r.slice(1))).toEqual([
      ['Q1', '0'], ['Q2', '2'], ['Q3', '0'], ['Q4', '0'],
    ]);
    expect(rowOf(rows, 'Bench technicals')[1]).toBe('1');
    expect(rows.filter((r) => r[0] === 'Timeouts used').map((r) => r.slice(1))).toEqual([
      ['Full', '1 of 3'], ['30', '0 of 2'], ['OT', '0 of 0'],
    ]);
    expect(rows.find((r) => r[2] === '#4')![1]).toBe('O"Neil, Jr.');
  });

  test('formula-like text is guarded with a leading quote; negative numbers are not', () => {
    const g = saveReconcile(withName(sample(), 'p4', '=SUM(1)'), 1, 6, null, '+note', now); // diff -2
    const rows = parse(bookCsv(g));
    expect(rows.find((r) => r[2] === '#4')![1]).toBe("'=SUM(1)");
    const rec = rows.findIndex((r) => r[0] === 'Reconcile');
    expect(rows[rec + 2]).toEqual(['Q1', '6', '8', 'Q1', '6', '8', '-2', 'noted', '', '2', "'+note"]);
  });

  test('header block and BOM', () => {
    const csv = bookCsv(game());
    expect(csv.startsWith('\uFEFFTeam,Opponent,Date,Home/Away,Coach,Scorer,Timekeeper\r\n')).toBe(true);
    expect(csv.split('\uFEFF').length).toBe(2);
    expect(parse(csv)[1]).toEqual(['Team A', "St. Mary's", '2026-11-14', 'home', 'Coach One', 'Scorer One', 'Timer One']);
  });
});

describe('playsCsv', () => {
  test('one row per event in order; us_score climbs 2, 3, 6; edited shows yes', () => {
    let g = add(game(), 1, { type: 'FG2', playerId: 'p4' }, { type: 'FG3', playerId: 'p4' },
      { type: 'FTM', playerId: 'p0' }, { type: 'FTX', playerId: 'p0' }, { type: 'OPP_PTS', oppPoints: 3 });
    g = editEvent(g, orderedEvents(g)[1].id, { type: 'FG2', playerId: 'p4' }, now);
    const rows = parse(playsCsv(g));
    expect(rows[0]).toEqual(['seq', 'period', 'team', 'number', 'player', 'event', 'points',
      'us_score', 'opp_score', 'entered_at', 'edited', 'detail', 'side', 'game_date', 'opponent', 'late_add']);
    expect(rows.length).toBe(1 + orderedEvents(g).length);
    expect(rows.slice(1).map((r) => r[0])).toEqual(['1', '2', '3', '4', '5']);
    expect(rows.slice(1, 4).map((r) => r[7])).toEqual(['2', '4', '5']);
    expect(rows[1].slice(1, 7)).toEqual(['Q1', 'us', '#4', 'Player Four', 'FG2', '2']);
    expect(rows[4].slice(5, 8)).toEqual(['FTX', '0', '5']);
    expect(rows[5].slice(2, 9)).toEqual(['opp', '', '', 'OPP_PTS', '3', '5', '3']);
    expect(rows.map((r) => r[10]).slice(1)).toEqual(['no', 'yes', 'no', 'no', 'no']);
  });

  // Book audit spec, Decided 3 and invariant 6: `late` (set by a fix too) is not what `late_add` reports.
  test('a late flag alone does not change the Plays CSV: late_add stays no', () => {
    const plain = add(game(), 1, { type: 'FG2', playerId: 'p4' });
    const flagged = add(game(), 1, { type: 'FG2', playerId: 'p4', late: true });
    const strip = (g: Game) => parse(playsCsv(g)).map((r) => r.filter((_, i) => i !== 9)); // entered_at is the clock
    expect(strip(flagged)).toEqual(strip(plain));
    expect(parse(playsCsv(flagged)).slice(1).map((r) => r[15])).toEqual(['no']);
  });

  // Book audit spec, invariant 6.
  test('late_add is yes only on a play carrying addedLate, and the first 15 columns are as without it', () => {
    const plain = add(game(), 1, { type: 'FG2', playerId: 'p4' }, { type: 'FOUL', playerId: 'p0' });
    const marked = add(add(game(), 1, { type: 'FG2', playerId: 'p4' }), 1, { type: 'FOUL', playerId: 'p0', late: true, addedLate: true });
    const rows = parse(playsCsv(marked));
    expect(rows[0][15]).toBe('late_add');
    expect(rows.slice(1).map((r) => r[15])).toEqual(['no', 'yes']);
    const first15 = (g: Game) => parse(playsCsv(g)).map((r) => r.slice(0, 15).filter((_, i) => i !== 9));
    expect(first15(marked)).toEqual(first15(plain));
  });

  test('seq is the row number even when orders are fractional or negative', () => {
    let g = add(game(), 1, { type: 'FG2', playerId: 'p4' }, { type: 'FG2', playerId: 'p4' });
    const [a, b] = orderedEvents(g);
    g = insertEventBefore(g, b.id, { type: 'FOUL', playerId: 'p4' }, now); // order 0.5
    g = insertEventBefore(g, a.id, { type: 'FOUL', playerId: 'p0' }, now); // order -1
    expect(parse(playsCsv(g)).slice(1).map((r) => r[0])).toEqual(['1', '2', '3', '4']);
  });

  test('a play added to Q1 from Q2 lands in Q1 and the running score stays right', () => {
    let g = add(game(), 1, { type: 'FG2', playerId: 'p4' }, { type: 'OPP_PTS', oppPoints: 2 });
    g = { ...g, currentPeriod: 2 };
    g = add(g, 2, { type: 'FG3', playerId: 'p00' }, { type: 'OPP_PTS', oppPoints: 3 });
    g = add(g, 1, { type: 'FTM', playerId: 'p0' }); // "Add play to Q1", made while in Q2
    const rows = parse(playsCsv(g)).slice(1);
    expect(rows.map((r) => [r[1], r[5], r[7], r[8]])).toEqual([
      ['Q1', 'FG2', '2', '0'],
      ['Q1', 'OPP_PTS', '2', '2'],
      ['Q1', 'FTM', '3', '2'],
      ['Q2', 'FG3', '6', '2'],
      ['Q2', 'OPP_PTS', '6', '5'],
    ]);
  });

  test('TIMEOUT rows carry their kind in detail; others leave it empty', () => {
    const g = add(game(), 1, { type: 'TIMEOUT', timeoutKind: 'thirty' }, { type: 'FG2', playerId: 'p4' });
    const rows = parse(playsCsv(g));
    expect(rows[1][5]).toBe('TIMEOUT');
    expect(rows[1][11]).toBe('thirty');
    expect(rows[2][11]).toBe('');
  });

  // Replaces 'plays CSV stays raw for formula-like text' (owner ruling 2026-11-30: the Plays CSV is guarded like the Book CSV).
  test('plays CSV guards formula-like text: =SUM(1) exports as \'=SUM(1)', () => {
    const rows = parse(playsCsv(add(withName(game(), 'p4', '=SUM(1)'), 1, { type: 'FG2', playerId: 'p4' })));
    expect(rows[1][4]).toBe("'=SUM(1)");
  });

  test('non-scoring events leave points empty; keeps raw 00 and BOM', () => {
    const g = add(game(), 1, { type: 'FOUL', playerId: 'p00' });
    const csv = playsCsv(g);
    expect(csv.startsWith('\uFEFFseq,')).toBe(true);
    const r = parse(csv)[1];
    expect(r[3]).toBe('#00'); // spec §6, inv. 9: numbers are written with #
    expect(r[6]).toBe('');
  });
});

describe('exportFilename', () => {
  test('slugs the opponent', () => {
    expect(exportFilename(game(), 'book')).toBe('bench-book_2026-11-14_st-mary-s_book.csv');
    expect(exportFilename({ ...game(), info: { ...info, opponent: '  Lincoln Jr. High! ' } }, 'plays'))
      .toBe('bench-book_2026-11-14_lincoln-jr-high_plays.csv');
    expect(exportFilename(game(), 'plays')).toBe('bench-book_2026-11-14_st-mary-s_plays.csv');
  });
});

const BOOK_BEFORE =
  '\uFEFF' + "Team,Opponent,Date,Home/Away,Coach,Scorer,Timekeeper\r\nTeam A,St. Mary's,2026-11-14,home,Coach One,Scorer One,Timer One\r\n\r\nScore by period (running score after each)\r\n,Q1,Q2,Q3,Q4,Final\r\nTeam A,2*,2*,2*,2*,2*\r\nSt. Mary's,,,,,\r\n\r\nPOS,PLAYER,NO.,FOULS,TECHS,Q1,Q2,Q3,Q4,2'S,3'S,FTA,FTM,TP\r\nC,Player Four,#4,1,0,2,,,,1,0,0,0,2\r\nTEAM TOTALS,,,1,0,,,,,1,0,0,0,2\r\n\r\nTeam fouls,Q1,1\r\nTeam fouls,Q2,0\r\nTeam fouls,Q3,0\r\nTeam fouls,Q4,0\r\nBench technicals,0\r\nTimeouts used,Full,0 of 3\r\nTimeouts used,30,0 of 2\r\nTimeouts used,OT,0 of 0\r\n\r\nReconcile\r\nPeriod,Book total,App total,Compared,Book,App,Diff,Status,Opp book total,Opp taps,Note\r\nQ1,,2,Q1,,2,,pending,,0,\r\nQ2,,2,Q1\u2013Q2,,2,,pending,,0,\r\nQ3,,2,Q1\u2013Q3,,2,,pending,,0,\r\nQ4,,2,Q1\u2013Q4,,2,,pending,,0,";

describe('both teams in the exports', () => {
  const oppRoster: Player[] = [{ id: 't14', number: '14', name: 'Rival Fourteen', pos: 'G' }];
  const them = (): Game => newGame(info, roster, now, oppRoster);

  test('a game with nothing recorded for them exports byte-identical to before', () => {
    let g = add(game(), 1, { type: 'FG2', playerId: 'p4' }, { type: 'FOUL', playerId: 'p4' });
    g = { ...g, roster: [roster[2]] };
    expect(bookCsv(g)).toBe(BOOK_BEFORE);
  });

  test('their block follows ours, before Reconcile', () => {
    const g = add(them(), 1, { type: 'FG2', playerId: 't14', side: 'them' }, { type: 'FOUL', side: 'them' },
      { type: 'TIMEOUT', timeoutKind: 'full', side: 'them' });
    const rows = parse(bookCsv(g));
    const at = rows.findIndex((r) => r[0] === "St. Mary's (Away)");
    expect(at).toBeGreaterThan(rows.findIndex((r) => r[0] === 'Timeouts used'));
    expect(at).toBeLessThan(rows.findIndex((r) => r[0] === 'Reconcile'));
    const block = rows.slice(at, rows.findIndex((r) => r[0] === 'Reconcile'));
    expect(block[1].slice(0, 5)).toEqual(['POS', 'PLAYER', 'NO.', 'FOULS', 'TECHS']);
    const line = block.find((r) => r[2] === '#14')!;
    expect(line[1]).toBe('Rival Fourteen');
    expect(line[line.length - 1]).toBe('2');
    expect(block.filter((r) => r[0] === 'Team fouls').length).toBe(4);
    expect(block.find((r) => r[0] === 'Team fouls' && r[1] === 'Q1')![2]).toBe('1');
    expect(block.some((r) => r[0] === 'Bench technicals')).toBe(true);
    expect(block.filter((r) => r[0] === 'Timeouts used').map((r) => r[2])).toEqual(['1 of 3', '0 of 2', '0 of 0']);
  });

  test('no their-block for taps-only legacy or roster-only games, but one play of theirs brings it', () => {
    const hasBlock = (g: Game) => parse(bookCsv(g)).some((r) => r[0] === "St. Mary's (Away)" || r[0] === "St. Mary's (Home)");
    const legacy = add(game(), 1, { type: 'OPP_PTS', oppPoints: 2 });
    expect(hasBlock(legacy)).toBe(false);
    // The score-by-period opponent row still shows the taps estimate.
    expect(scoreRow(parse(bookCsv(legacy)), "St. Mary's").slice(1, 2)).toEqual(['2*']);
    expect(hasBlock(them())).toBe(false);
    expect(hasBlock(add(them(), 1, { type: 'FOUL', side: 'them' }))).toBe(true);
  });

  test('oppPlaysRecorded is true only for a play on their side', () => {
    expect(oppPlaysRecorded(game())).toBe(false);
    expect(oppPlaysRecorded(add(game(), 1, { type: 'OPP_PTS', oppPoints: 2 }))).toBe(false);
    expect(oppPlaysRecorded(add(game(), 1, { type: 'FOUL', side: 'them' }))).toBe(true);
  });

  test('no block when nothing is recorded for them', () => {
    expect(parse(bookCsv(game())).some((r) => /\((Home|Away)\)$/.test(r[0]))).toBe(false);
  });

  test('opponent running score is blank when no points are recorded, even with taps on', () => {
    const g = { ...add(game(), 1, { type: 'FG2', playerId: 'p4' }), trackOpponentTaps: true };
    const row = scoreRow(parse(bookCsv(g)), "St. Mary's");
    expect(row.slice(1)).toEqual(['', '', '', '', '']);
  });

  test('opponent running score is estimated once their points are recorded, taps off', () => {
    const g = add(them(), 1, { type: 'FG2', playerId: 't14', side: 'them' });
    const row = scoreRow(parse(bookCsv(g)), "St. Mary's");
    expect(row[1]).toBe('2*');
  });

  test('a legacy game with taps off and an OPP_PTS tap estimates the opponent running score', () => {
    const g = { ...add(game(), 1, { type: 'OPP_PTS', oppPoints: 3 }), trackOpponentTaps: false };
    expect(scoreRow(parse(bookCsv(g)), "St. Mary's").slice(1, 6)).toEqual(['3*', '3*', '3*', '3*', '3*']);
  });

  test('plays CSV ends with a side column', () => {
    let g = add(them(), 1, { type: 'FG2', playerId: 'p4' }, { type: 'FG2', playerId: 't14', side: 'them' },
      { type: 'OPP_PTS', oppPoints: 3 });
    const rows = parse(playsCsv(g));
    const h = rows[0];
    expect(h[12]).toBe('side'); // spec §6: game_date, opponent follow it
    const col = (r: string[], n: string) => r[h.indexOf(n)];
    expect(col(rows[1], 'side')).toBe('home');
    expect(col(rows[1], 'team')).toBe('us');
    expect(col(rows[2], 'team')).toBe('opp');
    expect(col(rows[2], 'number')).toBe('#14');
    expect(col(rows[2], 'player')).toBe('Rival Fourteen');
    expect(col(rows[2], 'event')).toBe('FG2');
    expect(col(rows[2], 'side')).toBe('away');
    expect(col(rows[2], 'opp_score')).toBe('2');
    expect(col(rows[3], 'team')).toBe('opp');
    expect(col(rows[3], 'side')).toBe('away');
    expect(col(rows[3], 'number')).toBe('');
    expect(col(rows[3], 'player')).toBe('');
    expect(col(rows[3], 'opp_score')).toBe('5');
  });
});

describe('Book CSV: plays with no number get their own row', () => {
  const oppRoster: Player[] = [{ id: 't14', number: '14', name: 'Rival Fourteen', pos: 'G' }];
  const them = (): Game => newGame(info, roster, now, oppRoster);
  const H = ['POS', 'PLAYER', 'NO.', 'FOULS', 'TECHS', 'Q1', 'Q2', 'Q3', 'Q4', "2'S", "3'S", 'FTA', 'FTM', 'TP'];
  const col = (r: string[], name: string) => Number(r[H.indexOf(name)]);
  /** One team's rows between its header and TEAM TOTALS, the totals row, and its team-foul and bench-tech rows. */
  function block(rows: string[][], title: string | null) {
    const from = title === null ? 0 : rows.findIndex((r) => r[0] === title);
    const head = rows.findIndex((r, i) => i >= from && r[0] === 'POS');
    const totals = rows.findIndex((r, i) => i > head && r[0] === 'TEAM TOTALS');
    const end = rows.findIndex((r, i) => i > totals && r[0] === 'Bench technicals');
    return {
      lines: rows.slice(head + 1, totals),
      totals: rows[totals],
      teamFouls: rows.slice(totals, end).filter((r) => r[0] === 'Team fouls').reduce((n, r) => n + Number(r[2]), 0),
      benchTechs: Number(rows[end][1]),
    };
  }
  const sum = (lines: string[][], name: string) => lines.reduce((n, r) => n + col(r, name), 0);

  // Theirs: #14 a +2 and a foul; no number: a +3, an FT made, an FT missed, a +2 in Q2, two fouls, a tech;
  // one bench tech. Ours: #4 a +2 and a no-number +2 and foul.
  function mixed(): Game {
    let g = add(them(), 1,
      { type: 'FG2', playerId: 't14', side: 'them' }, { type: 'FOUL', playerId: 't14', side: 'them' },
      { type: 'FG3', side: 'them' }, { type: 'FTM', side: 'them' }, { type: 'FTX', side: 'them' },
      { type: 'FOUL', side: 'them' }, { type: 'TECH', side: 'them' }, { type: 'BENCH_TECH', side: 'them' },
      { type: 'FG2', playerId: 'p4' }, { type: 'FG2' }, { type: 'FOUL' });
    g = { ...g, currentPeriod: 2 };
    g = add(g, 2, { type: 'FG2', side: 'them' }, { type: 'FOUL', side: 'them' });
    return g;
  }

  test("their TP is the sum of their rows, and so are 2'S, 3'S, FTA and FTM", () => {
    const rows = parse(bookCsv(mixed()));
    const t = block(rows, "St. Mary's (Away)");
    expect(derive(mixed()).opp.total).toBe(8);
    expect(sum(t.lines, 'TP')).toBe(8);
    expect(col(t.totals, 'TP')).toBe(8);
    for (const c of ["2'S", "3'S", 'FTA', 'FTM'] as const) expect(col(t.totals, c)).toBe(sum(t.lines, c));
    expect([col(t.totals, "2'S"), col(t.totals, "3'S"), col(t.totals, 'FTA'), col(t.totals, 'FTM')]).toEqual([2, 1, 2, 1]);
  });

  test('their foul column equals team fouls minus bench techs, and TEAM TOTALS includes the row', () => {
    const t = block(parse(bookCsv(mixed())), "St. Mary's (Away)");
    expect(t.teamFouls).toBe(5);
    expect(t.benchTechs).toBe(1);
    expect(sum(t.lines, 'FOULS')).toBe(t.teamFouls - t.benchTechs);
    expect(col(t.totals, 'FOULS')).toBe(4);
    expect(col(t.totals, 'TECHS')).toBe(1);
  });

  test('the row reads "No number" with NO. blank, after the player rows and before TEAM TOTALS', () => {
    const t = block(parse(bookCsv(mixed())), "St. Mary's (Away)");
    expect(t.lines.map((r) => r[1])).toEqual(['Rival Fourteen', 'No number']);
    const nn = t.lines[1];
    expect(nn).toEqual(['', 'No number', '', '3', '1', '3 FT 0', '2', '', '', '1', '1', '2', '1', '6']);
  });

  test('our team gets the row too', () => {
    const us = block(parse(bookCsv(mixed())), null);
    expect(us.lines.map((r) => r[1])).toEqual(['Player Zero', 'Player Double', 'Player Four', 'No number']);
    expect(sum(us.lines, 'TP')).toBe(4);
    expect(col(us.totals, 'TP')).toBe(4);
    expect(sum(us.lines, 'FOULS')).toBe(us.teamFouls - us.benchTechs);
  });

  test('a team with no no-number play has no such row', () => {
    const g = add(them(), 1, { type: 'FG2', playerId: 't14', side: 'them' }, { type: 'FG2', playerId: 'p4' }, { type: 'BENCH_TECH' });
    const rows = parse(bookCsv(g));
    expect(rows.some((r) => r[1] === 'No number')).toBe(false);
  });

  test("legacy opponent points, with their plays, count in the row's TP so the rows still add up", () => {
    const g = add(them(), 1, { type: 'FG2', playerId: 't14', side: 'them' }, { type: 'OPP_PTS', oppPoints: 3 });
    const t = block(parse(bookCsv(g)), "St. Mary's (Away)");
    expect(sum(t.lines, 'TP')).toBe(5);
    expect(col(t.totals, 'TP')).toBe(5);
  });
});

describe('opp-record predicates', () => {
  const r: Player[] = [{ id: 't1', number: '1', name: 'Rival One', pos: 'G' }];
  test('hasOppRecord', () => {
    expect(hasOppRecord(game())).toBe(false);
    expect(hasOppRecord(newGame(info, roster, now, r))).toBe(true);
    expect(hasOppRecord(add(game(), 1, { type: 'OPP_PTS', oppPoints: 2 }))).toBe(true);
    expect(hasOppRecord(add(game(), 1, { type: 'FOUL', side: 'them' }))).toBe(true);
  });
  test('oppPointsRecorded', () => {
    expect(oppPointsRecorded(game())).toBe(false);
    expect(oppPointsRecorded(add(newGame(info, roster, now, r), 1, { type: 'FOUL', side: 'them' }))).toBe(false);
    expect(oppPointsRecorded(add(game(), 1, { type: 'OPP_PTS', oppPoints: 2 }))).toBe(true);
    for (const type of ['FG2', 'FG3', 'FTM', 'FTX'] as const) {
      expect(oppPointsRecorded(add(game(), 1, { type, side: 'them' }))).toBe(true);
    }
  });
});

const PLAYS_13 = ['seq', 'period', 'team', 'number', 'player', 'event', 'points', 'us_score', 'opp_score',
  'entered_at', 'edited', 'detail', 'side'];

describe('Plays CSV columns (spec §6, inv. 7, inv. 9)', () => {
  test('first 13 header names unchanged; then game_date, opponent, and late_add last (book audit spec, Decided 3)', () => {
    const h = parse(playsCsv(sample()))[0];
    expect(h.slice(0, 13)).toEqual(PLAYS_13);
    expect(h.slice(13)).toEqual(['game_date', 'opponent', 'late_add']);
  });
  test('numbers 0, 00, 05 are written #0, #00, #05; no player is blank (inv. 9)', () => {
    const g = add(newGame(info, [
      { id: 'a', number: '0', name: 'Player Zero', pos: 'G' },
      { id: 'b', number: '00', name: 'Player Double', pos: 'F' },
      { id: 'c', number: '05', name: 'Player Five', pos: 'C' },
    ], now), 1, { type: 'FG2', playerId: 'a' }, { type: 'FG2', playerId: 'b' }, { type: 'FG2', playerId: 'c' },
    { type: 'OPP_PTS', oppPoints: 2 });
    const rows = parse(playsCsv(g)).slice(1);
    expect(rows.map((r) => r[3])).toEqual(['#0', '#00', '#05', '']);
    expect(rows[0].slice(13)).toEqual(['2026-11-14', "St. Mary's", 'no']);
  });
});

describe('names-out export (spec §5, inv. 8)', () => {
  const ninfo: GameInfo = {
    team: 'Zephyr Owls', opponent: 'Quillon Rams', date: '2026-11-14', homeAway: 'home',
    coach: 'Coach Wren', scorer: 'Scorer Pike', timer: 'Timer Moss',
  };
  const mine: Player[] = [
    { id: 'p1', number: '7', name: 'Ondine Farrow', pos: 'G' },
    { id: 'p2', number: '00', name: 'Brisa Tolland', pos: 'F' },
  ];
  const theirs: Player[] = [{ id: 'o1', number: '9', name: 'Tamsin Veck', pos: 'F' }];
  const FORBID = ['Zephyr', 'Owls', 'Quillon', 'Rams', 'Wren', 'Pike', 'Moss', 'Ondine', 'Farrow',
    'Brisa', 'Tolland', 'Tamsin', 'Veck', 'quillon'];
  function fixture(): Game {
    let g = newGame(ninfo, mine, now, theirs);
    g = add(g, 1, { type: 'FG2', playerId: 'p1' }, { type: 'FG3', playerId: 'p2' },
      { type: 'FG2', playerId: 'o1', side: 'them' } as EventDraft, { type: 'OPP_PTS', oppPoints: 2 });
    return saveReconcile(g, 1, 5, 4, 'Brisa Tolland missed a foul, Ondine confirmed', now);
  }
  const out = { namesOut: true };

  test('no CSV cell or filename carries any invented name', () => {
    const g = fixture();
    const files = [
      bookCsv(g, out), playsCsv(g, out), usageCsv(g, ZERO_USAGE, '1.3.0', out),
      exportFilename(g, 'book', out), exportFilename(g, 'plays', out), usageFilename(g, out),
    ];
    for (const f of files) for (const n of FORBID) expect(f).not.toContain(n);
    expect(exportFilename(g, 'book', out)).toBe('bench-book_2026-11-14_book.csv');
    expect(exportFilename(g, 'plays', out)).toBe('bench-book_2026-11-14_plays.csv');
  });

  test('the fixture really contains those names in the normal export (the check can fail)', () => {
    const g = fixture();
    const normal = bookCsv(g) + playsCsv(g);
    for (const n of ['Zephyr', 'Quillon', 'Wren', 'Pike', 'Moss', 'Ondine', 'Brisa', 'Tamsin']) expect(normal).toContain(n);
  });

  test('team names read Home and Away by side', () => {
    const g = fixture();
    const rows = parse(bookCsv(g, out));
    expect(rows[1].slice(0, 2)).toEqual(['Home', 'Away']);
    const away = { ...g, info: { ...g.info, homeAway: 'away' as const } };
    expect(parse(bookCsv(away, out))[1].slice(0, 2)).toEqual(['Away', 'Home']);
  });

  test('every cell the option does not blank or replace equals the normal export (inv. 8)', () => {
    const g = fixture();
    const sameExceptNames = (a: string[][], b: string[][]) => {
      expect(b.length).toBe(a.length);
      let changed = 0;
      a.forEach((row, r) => {
        expect(b[r].length).toBe(row.length);
        row.forEach((c, k) => {
          if (c === b[r][k]) return;
          changed++;
          // Only a cell that held a name (or a quarter note) may differ.
          expect(FORBID.some((n) => c.includes(n))).toBe(true);
        });
      });
      expect(changed).toBeGreaterThan(0);
    };
    sameExceptNames(parse(bookCsv(g)), parse(bookCsv(g, out)));
    // Exact replacement values (spec §5): a blanked cell changed to 'x' must fail.
    const nb = parse(bookCsv(g, out));
    const noteCol = nb.find((r) => r[0] === 'Period')!.indexOf('Note');
    const q1 = nb.find((r) => r[0] === 'Q1' && r.length === nb.find((x) => x[0] === 'Period')!.length)!;
    expect(q1[noteCol]).toBe('');
    expect(nb.find((r) => r[0] === 'Away' && r.length === 1)).toBeTruthy(); // opponent block title
    const scoreIdx = nb.findIndex((r) => r[0].startsWith('Score by period'));
    expect(nb[scoreIdx + 2][0]).toBe('Home');
    expect(nb[scoreIdx + 3][0]).toBe('Away');
    sameExceptNames(parse(playsCsv(g)), parse(playsCsv(g, out)));
    const u = { ...ZERO_USAGE, taps: 3, plays: 2, quickPlays: 1 };
    expect(usageCsv(g, u, '1.3.0', out)).toBe(usageCsv(g, u, '1.3.0'));
  });

  test('a game with no opponent roster and blank staff does not throw', () => {
    const bare = newGame({ ...ninfo, coach: '', scorer: '', timer: '' }, mine, now);
    const g = add(bare, 1, { type: 'FG2', playerId: 'p1' });
    expect(() => { bookCsv(g, out); playsCsv(g, out); usageCsv(g, ZERO_USAGE, '1.3.0', out); }).not.toThrow();
    expect(parse(playsCsv(g, out))[1][14]).toBe('');
  });
});

// Book audit spec (docs/superpowers/specs/2026-12-11-book-audit-design.md), Decided 1 and invariants 1, 2, 5.
describe('Book CSV: players by jersey number', () => {
  const shuffled: Player[] = [
    { id: 'n12', number: '12', name: 'Player Twelve', pos: 'G' },
    { id: 'n0', number: '0', name: 'Player Zero', pos: 'G' },
    { id: 'n5', number: '5', name: 'Player Five', pos: 'F' },
    { id: 'n00', number: '00', name: 'Player Double', pos: 'F' },
    { id: 'n3', number: '3', name: 'Player Three', pos: 'C' },
  ];
  const played = (): Game => {
    let g = newGame(info, shuffled, now);
    g = add(g, 1, { type: 'FG2', playerId: 'n12' }, { type: 'FG3', playerId: 'n0' }, { type: 'FOUL', playerId: 'n5' },
      { type: 'FTM', playerId: 'n00' }, { type: 'FTX', playerId: 'n00' }, { type: 'FG2' });
    return add(g, 2, { type: 'FG2', playerId: 'n3' }, { type: 'FOUL', playerId: 'n12' });
  };
  const block = (g: Game) => {
    const rows = parse(bookCsv(g));
    const head = rows.findIndex((r) => r[0] === 'POS');
    const end = rows.findIndex((r) => r[0] === 'TEAM TOTALS');
    return { header: rows[head], lines: rows.slice(head + 1, end), totals: rows[end] };
  };

  test('Decided 1: 0, 00, 3, 5, 12, then No number', () => {
    expect(block(played()).lines.map((r) => r[2] || r[1])).toEqual(['#0', '#00', '#3', '#5', '#12', 'No number']);
  });

  test("invariant 1: each player's row holds derive's line for that player, whatever the order", () => {
    const g = played();
    const { header, lines } = block(g);
    const d = derive(g).us;
    const at = (name: string) => header.indexOf(name);
    for (const p of shuffled) {
      const row = lines.find((r) => r[2] === `#${p.number}`)!;
      const line = d.players.find((l) => l.playerId === p.id)!;
      expect([row[1], row[at('FOULS')], row[at('Q1')], row[at('Q2')], row[at("2'S")], row[at("3'S")], row[at('FTA')], row[at('FTM')], row[at('TP')]])
        .toEqual([p.name, String(line.fouls), (line.marksByPeriod[1] ?? []).join(' '), (line.marksByPeriod[2] ?? []).join(' '),
          String(line.fg2), String(line.fg3), String(line.fta), String(line.ftm), String(line.points)]);
    }
    expect(lines.length).toBe(shuffled.length + 1);
  });

  test('invariant 5: the rows still sum to TEAM TOTALS (10 points: 2 + 3 + 1 + 2 no number + 2)', () => {
    const { header, lines, totals } = block(played());
    const tp = header.indexOf('TP');
    expect(lines.reduce((a, r) => a + Number(r[tp]), 0)).toBe(10);
    expect(totals[tp]).toBe('10');
  });

  test('invariant 2: the stored roster keeps its Setup order', () => {
    const g = played();
    bookCsv(g);
    expect(g.roster.map((p) => p.number)).toEqual(['12', '0', '5', '00', '3']);
  });
});
