import { expect, test, type Page } from '@playwright/test';
import { downloadCsv, parseCsv } from './csv';
import { OPPONENT, ROSTER, TEAM, ui } from './fixture';

/*
 * 1.3 small UI items: docs/superpowers/specs/2026-11-30-1-3-batch-design.md, sections 3 to 5 and
 * invariants 6, 8 and 10. Nothing here imports from src/; invented names only.
 */
const exact = (name: string) => ({ name, exact: true });

async function start(page: Page) {
  const app = ui(page);
  await page.goto('/');
  await app.fillSetup(OPPONENT, TEAM);
  await app.startGame();
  return app;
}

async function usage(page: Page) {
  const app = ui(page);
  await app.openEnd();
  const [header, row] = await downloadCsv(page, page.getByRole('button', exact('Usage CSV')));
  return (k: string) => Number(row[header.indexOf(k)]);
}

test('inv. 6: a row +2 then a sheet +3 gives quick_plays 1 and plays 2', async ({ page }) => {
  const app = await start(page);
  await app.quick2('Home', '4').click(); // spec 2: the one-tap path records and counts as quick
  await app.score('Player Two', '+3'); // the sheet: a play, not a quick play
  const v = await usage(page);
  expect(v('plays')).toBe(2); // inv. 6
  expect(v('quick_plays')).toBe(1); // inv. 6
});

test('inv. 6: an out row +2 opens the sheet, and Enter a play anyway adds 0 to quick_plays', async ({ page }) => {
  const app = await start(page);
  for (let i = 0; i < 5; i++) await app.foul('Player One'); // five sheet fouls: out, no quick plays
  await app.half('Home').getByRole('button', { name: /^Home #4, \+2/ }).click();
  await page.getByRole('dialog').getByRole('button', exact('Enter a play anyway')).click();
  await page.getByRole('dialog').getByRole('button', exact('+2')).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const v = await usage(page);
  expect(v('plays')).toBe(6);
  expect(v('quick_plays')).toBe(0); // inv. 6
});

async function toQ4(page: Page) {
  const app = ui(page);
  for (const q of ['Q1', 'Q2', 'Q3']) await app.endPeriod(q);
  return app;
}

test('inv. 10: tied at Q4 makes Start overtime the white main button; not tied makes End game', async ({ page }) => {
  for (const tied of [true, false]) {
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    const app = await start(page);
    await app.score('Player One', '+2');
    await app.opp(2);
    if (!tied) await app.score('Player One', '+2');
    await toQ4(page);
    await page.getByRole('navigation').getByRole('button', exact('End Q4')).click();
    const dlg = page.getByRole('dialog');
    await expect(dlg.getByText(`App score: Home ${tied ? 2 : 4}, Away 2`)).toBeVisible();
    const ot = dlg.getByRole('button', { name: /^Start overtime/ });
    const end = dlg.getByRole('button', { name: /^End game/ });
    await expect(tied ? ot : end).toHaveClass(/bg-white/);
    await expect(tied ? ot : end).toHaveClass(/text-slate-900/);
    await expect(tied ? end : ot).not.toHaveClass(/bg-white/);
    await expect(tied ? end : ot).toHaveClass(/border-2/);
    // m4: the main button drops its colored border (a kept one would read as the state it marks).
    await expect(tied ? ot : end).not.toHaveClass(/border-(sky|red)-/);
  }
});

test('inv. 10: a one-team game has no main button at the end of Q4', async ({ page }) => {
  await page.goto('/');
  await page.getByText('Game details', { exact: true }).click();
  await page.getByLabel('Our team (optional)').fill(TEAM);
  await page.getByLabel('Player 1 name', { exact: true }).fill('Player One');
  await page.getByLabel('Player 1 number', { exact: true }).fill('4');
  await ui(page).startGame();
  await toQ4(page);
  await page.getByRole('navigation').getByRole('button', exact('End Q4')).click();
  const dlg = page.getByRole('dialog');
  for (const b of [dlg.getByRole('button', { name: /^Start overtime/ }), dlg.getByRole('button', { name: /^End game/ })]) {
    await expect(b).not.toHaveClass(/bg-white/);
    await expect(b).toHaveClass(/border-2/);
  }
});

test('Review Focus 4: OT1 not tied makes End game the white main button', async ({ page }) => {
  const app = await start(page);
  await app.score('Player One', '+2');
  await app.opp(2);
  await toQ4(page);
  await app.endPeriodThen('Q4', 'Start overtime');
  await app.score('Player One', '+2'); // Home 4, Away 2 in OT1
  await page.getByRole('navigation').getByRole('button', exact('End OT1')).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByText('App score: Home 4, Away 2')).toBeVisible();
  const end = dlg.getByRole('button', { name: /^End game/ });
  await expect(end).toHaveClass(/bg-white/);
  await expect(end).not.toHaveClass(/border-(sky|red)-/);
  await expect(dlg.getByRole('button', { name: /^Start overtime/ })).not.toHaveClass(/bg-white/);
});

test('Review Focus 4: OT1 tied gives the same sheet', async ({ page }) => {
  const app = await start(page);
  await app.score('Player One', '+2');
  await app.opp(2);
  await toQ4(page);
  await app.endPeriodThen('Q4', 'Start overtime');
  await page.getByRole('navigation').getByRole('button', exact('End OT1')).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg.getByText('App score: Home 2, Away 2')).toBeVisible();
  await expect(dlg.getByRole('button', { name: /^Start overtime/ })).toHaveClass(/bg-white/);
});

test('spec 3: a bench tech reads 1 tech; none reads Tech', async ({ page }) => {
  const app = await start(page);
  const bench = app.half('Home').getByRole('button', { name: /^Bench \/ coach tech/ });
  await expect(bench).toHaveText('Tech');
  await app.benchTech('Home');
  await expect(bench).toHaveText('1 tech');
  await expect(app.half('Home').getByTestId('bench-techs')).toHaveText('1 tech');
});

test('inv. 8: Leave names out blanks names in the Plays CSV and puts the date alone in the filename', async ({ page }) => {
  const app = await start(page);
  await app.score('Player One', '+2');
  await app.openEnd();
  const box = page.getByLabel('Leave names out');
  await expect(box).not.toBeChecked(); // spec 5: off by default
  await box.check();
  const [download] = await Promise.all([page.waitForEvent('download'), app.exportButton('Plays CSV').click()]);
  expect(download.suggestedFilename()).toMatch(/^bench-book_\d{4}-\d{2}-\d{2}_plays\.csv$/); // inv. 8
  let text = '';
  for await (const chunk of await download.createReadStream()) text += chunk;
  const rows = parseCsv(text);
  expect(rows.length).toBeGreaterThan(1);
  for (const n of [TEAM, OPPONENT, ...ROSTER.map((p) => p.name)]) expect(text).not.toContain(n); // inv. 8
});
