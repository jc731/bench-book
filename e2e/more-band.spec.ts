import { expect, test, type Page } from '@playwright/test';
import { downloadCsv } from './csv';
import { colorContrast, ui, type Side } from './fixture';

/*
 * 1.4 the "⌄ N more" band (docs/superpowers/specs/2026-11-30-1-4-more-band-design.md): its invariants
 * 1-10 and the plan's Review Focus 1, 3 and 4. Expected counts are computed from the rows' own boxes in
 * the page, never read from the band. The 1.1 test of a 16 px fade did not exist in e2e (the fade was
 * decoration), so no assertion is replaced. Nothing here imports from src/; invented names only.
 */
const exact = (name: string) => ({ name, exact: true });
const listOf = (page: Page, side: Side) => ui(page).half(side).getByTestId('row-list');
const bandOf = (page: Page, side: Side) => ui(page).half(side).getByRole('button', { name: /more players below, scroll$/ });
const score = (page: Page, home: number, away: number) => expect(page.getByLabel(`Score Home ${home}, Away ${away}`)).toBeVisible();

/** Setup with `home` players numbered 10.. and `away` opponents numbered 30.. (none: a one-team game). */
async function setup(page: Page, home: number, away?: number) {
  await page.clock.install({ time: new Date('2026-11-30T18:00:00') });
  await page.goto('/');
  const app = ui(page);
  for (let i = 0; i < home; i++) {
    if (i > 0) await page.getByRole('button', exact('Add player')).click();
    await page.getByLabel(`Player ${i + 1} number`, { exact: true }).fill(String(10 + i));
    await page.getByLabel(`Player ${i + 1} name`, { exact: true }).fill(`Player ${i + 1}`);
  }
  if (away) await app.fillOppRoster(Array.from({ length: away }, (_, i) => ({ number: String(30 + i) })));
  await app.startGame();
  return app;
}

/**
 * From the rows' boxes: the list's foot (bottom) less the band's 24 px is the band's top (spec Decided 1),
 * and N counts rows whose bottom is more than 2 px below it (Decided 2).
 */
const rowsBelow = (page: Page, side: Side) =>
  listOf(page, side).evaluate((list) => {
    const bandTop = list.getBoundingClientRect().bottom - 24;
    return [...list.querySelectorAll('[data-row-id]')].filter((el) => el.getBoundingClientRect().bottom > bandTop + 2).length;
  });

for (const side of ['Home', 'Away'] as const) {
  test(`${side}: 13 a side shows the band with N from the row boxes, named for it; contrast is 4.5:1 (inv. 1, 5, 6)`, async ({ page }) => {
    await setup(page, 13, 13);
    const n = await rowsBelow(page, side);
    expect(n).toBeGreaterThan(0);
    const band = bandOf(page, side);
    await expect(band).toBeVisible();
    await expect(band).toHaveText(`⌄ ${n} more`); // inv. 1
    await expect(band).toHaveAccessibleName(`${n} more players below, scroll`); // inv. 6
    expect(await colorContrast(band, 'color')).toBeGreaterThanOrEqual(4.5); // inv. 5
    expect((await band.boundingBox())!.height).toBe(24); // Decided 1
  });
}

test('five a side shows no band on either half (inv. 4)', async ({ page }) => {
  await setup(page, 5, 5);
  await expect(page.getByRole('button', { name: /more players below/ })).toHaveCount(0);
});

test('a one-team game: Away has no rows and no band (Review Focus 4)', async ({ page }) => {
  await setup(page, 13);
  await expect(bandOf(page, 'Home')).toBeVisible();
  await expect(bandOf(page, 'Away')).toHaveCount(0);
});

test('a tap puts the covered row at the top and records nothing (inv. 2)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // the scroll lands at once
  const app = await setup(page, 13, 13);
  const list = listOf(page, 'Home');
  // The first row whose bottom is more than 2 px below the band's top, before the tap.
  const covered = await list.evaluate((el) => {
    const bandTop = el.getBoundingClientRect().bottom - 24;
    return [...el.querySelectorAll<HTMLElement>('[data-row-id]')].find((r) => r.getBoundingClientRect().bottom > bandTop + 2)!.dataset.rowId!;
  });
  const before = await page.evaluate(() => localStorage.getItem('benchbook:game'));
  await bandOf(page, 'Home').click();
  await expect.poll(() => list.evaluate((el, id) => {
    const r = el.querySelector(`[data-row-id="${id}"]`)!.getBoundingClientRect();
    return Math.abs(r.top - el.getBoundingClientRect().top);
  }, covered)).toBeLessThanOrEqual(1); // inv. 2
  await score(page, 0, 0);
  expect(await page.evaluate(() => localStorage.getItem('benchbook:game'))).toBe(before); // no play
  await app.openEnd();
  const [header, row] = await downloadCsv(page, page.getByRole('button', exact('Usage CSV')));
  expect(Number(row[header.indexOf('plays')])).toBe(0);
});

test('scrolled to the end the band is gone and the last row is fully visible (inv. 3)', async ({ page }) => {
  await setup(page, 13, 13);
  const list = listOf(page, 'Home');
  await list.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
  await expect(bandOf(page, 'Home')).toHaveCount(0);
  const clear = await list.evaluate((el) => {
    const rows = [...el.querySelectorAll('[data-row-id]')];
    return el.getBoundingClientRect().bottom - rows[rows.length - 1].getBoundingClientRect().bottom;
  });
  expect(clear).toBeGreaterThanOrEqual(24 - 1); // the padding that equals the band's height (Decided 4)
});

test('with reduced motion a tap scrolls with behavior auto; otherwise smooth (inv. 7)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setup(page, 13, 13);
  await page.evaluate(() => {
    const w = window as unknown as { __scrolls: string[] };
    w.__scrolls = [];
    const orig = Element.prototype.scrollTo;
    Element.prototype.scrollTo = function (this: Element, ...a: unknown[]) {
      w.__scrolls.push(String((a[0] as ScrollToOptions | undefined)?.behavior));
      return (orig as (...x: unknown[]) => void).apply(this, a);
    } as typeof Element.prototype.scrollTo;
  });
  await bandOf(page, 'Home').click();
  expect(await page.evaluate(() => (window as unknown as { __scrolls: string[] }).__scrolls)).toEqual(['auto']);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await bandOf(page, 'Away').click();
  expect(await page.evaluate(() => (window as unknown as { __scrolls: string[] }).__scrolls)).toEqual(['auto', 'smooth']);
});

test('after a swapping bench +2 N is right at the top, and a band tap inside the guard window does nothing (inv. 8, Review Focus 2)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const app = await setup(page, 13, 13);
  await page.clock.pauseAt(new Date('2026-11-30T19:00:00'));
  const list = listOf(page, 'Home');
  await list.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
  await app.quick2('Home', '22').click(); // the last bench row: it swaps into the top five
  await page.clock.runFor(550); // the swap is drawn at 500; 50 ms into the guard window
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(0);
  const n = await rowsBelow(page, 'Home');
  await expect(bandOf(page, 'Home')).toHaveText(`⌄ ${n} more`);
  await bandOf(page, 'Home').click({ force: true });
  expect(await list.evaluate((el) => el.scrollTop)).toBe(0); // guarded
  await page.clock.runFor(600);
  await bandOf(page, 'Home').click();
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0); // allowed again
});

test('a tap on the visible part of a row partly under the band records its play (inv. 9)', async ({ page }) => {
  await setup(page, 13, 13);
  const list = listOf(page, 'Home');
  // Scroll so the row numbered 15 ends 10 px below the band's top: 46 px of it show above the band.
  await list.evaluate((el) => {
    const row = el.querySelector('[data-row-id]:nth-child(1)')!.parentElement!.children[5] as HTMLElement;
    const bandTop = el.getBoundingClientRect().bottom - 24;
    el.scrollTo({ top: el.scrollTop + row.getBoundingClientRect().bottom - (bandTop + 10) });
  });
  const plus2 = ui(page).quick2('Home', '15');
  const box = (await plus2.boundingBox())!;
  const bandTop = (await list.boundingBox())!.y + (await list.boundingBox())!.height - 24;
  expect(box.y).toBeLessThan(bandTop - 20); // the premise: the button's top part is clear of the band
  expect(box.y + box.height).toBeGreaterThan(bandTop); // and its foot is under it
  // Inside the old 16 px fade, above the band: the click must pass through the fade to record (review final-review deferred item).
  // A raw mouse click at that point: locator.click would scroll the row clear of the fade first and hide the very layer under test.
  await page.mouse.click(box.x + box.width / 2, bandTop - 8);
  await score(page, 2, 0);
});

test('at 320 px wide a two-digit count fits on one line (inv. 10); at 125% text size at 390 px too (Review Focus 3)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 664 });
  await setup(page, 15, 5);
  const band = bandOf(page, 'Home');
  await expect(band).toHaveText(/^⌄ \d\d more$/);
  const oneLine = () => band.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return { lines: new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size, fits: el.scrollWidth <= el.clientWidth, h: el.getBoundingClientRect().height };
  });
  expect(await oneLine()).toEqual({ lines: 1, fits: true, h: 24 });
  await page.setViewportSize({ width: 390, height: 664 });
  await page.evaluate(() => (document.documentElement.style.fontSize = '125%'));
  expect(await oneLine()).toEqual({ lines: 1, fits: true, h: 24 });
});

test('a roster that shrinks until everything fits loses the band (Review Focus 1)', async ({ page }) => {
  await setup(page, 8, 5);
  await expect(bandOf(page, 'Home')).toBeVisible();
  await page.getByRole('navigation').getByRole('button', exact('More')).click();
  await page.getByRole('dialog').getByRole('button', exact('Edit teams')).click();
  for (const n of [8, 7, 6]) await page.getByRole('button', exact(`Remove player ${n}`)).click(); // the bench: no plays, off the floor
  await page.getByRole('button', exact('Save')).click();
  await expect(ui(page).half('Home').getByRole('group')).toHaveCount(5);
  await expect(bandOf(page, 'Home')).toHaveCount(0);
});

/*
 * 1.4 two small fixes (spec items 7 and 8; invariants 11 and 12). Expected wording is the spec's.
 */
test('Setup shows the first-five line under both rosters (inv. 12, spec 7)', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('The first five start. Change them with Starters before the first play.')).toHaveCount(2);
});

test('Ask whose number again: that team only, one undoable entry, no play, no plays count (inv. 11, spec 8, Review Focus 5)', async ({ page }) => {
  const app = await setup(page, 6, 6);
  const dialog = page.getByRole('dialog');
  const ask = dialog.getByRole('button', exact('Ask whose number again'));
  const plusPlay = (side: Side) => app.half(side).getByRole('button', exact('+ Play'));
  const stopAsking = async (side: Side) => {
    await plusPlay(side).click();
    await dialog.getByRole('button', exact('+2')).click();
    await dialog.getByRole('button', exact('Stop asking this game')).click();
  };

  // Stop asking on Away (this records one play).
  await plusPlay('Away').click();
  await expect(ask).toHaveCount(0); // not offered while asking is on
  await dialog.getByRole('button', exact('+2')).click();
  await dialog.getByRole('button', exact('Stop asking this game')).click();
  await score(page, 0, 2);

  // Review Focus 5: the bar's Undo of the play that set Stop asking takes the button away again (one entry).
  await page.getByRole('button', exact('Undo')).click();
  await score(page, 0, 0);
  await plusPlay('Away').click();
  await expect(ask).toHaveCount(0);
  await dialog.getByRole('button', exact('Done')).click();
  await expect(dialog).toHaveCount(0);
  await stopAsking('Away'); // set it again
  await score(page, 0, 2);

  // Stop asking on Home too, so "Home is unchanged" has a setting to lose.
  await stopAsking('Home');
  await score(page, 2, 2);

  // Away's + Play offers the way back; tapping it records no play.
  await plusPlay('Away').click();
  await ask.click();
  await score(page, 2, 2);
  await expect(dialog.getByTestId('sheet-status')).toHaveText('Asking whose number again (Away)');
  await expect(ask).toHaveCount(0);

  // Undo puts Stop asking back, so the button shows again.
  await dialog.getByRole('button', exact('Undo')).click();
  await expect(ask).toBeVisible();
  await ask.click();
  await expect(ask).toHaveCount(0);
  await dialog.getByRole('button', exact('Done')).click();

  // Away asks Whose number? again; Home still has Stop asking on: it offers the button and records straight away.
  await plusPlay('Away').click();
  await dialog.getByRole('button', exact('+2')).click();
  await expect(dialog).toHaveAccessibleName('Whose number?');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await plusPlay('Home').click();
  await expect(ask).toBeVisible(); // would be gone if the toggle had cleared both sides
  await dialog.getByRole('button', exact('+2')).click();
  await expect(dialog).toHaveCount(0); // no Whose number? prompt
  await score(page, 4, 2);

  // Usage (spec 8): the toggle bumped only taps. Plays: Away, Away (re-set), Home, Home = 4. Undos 2 (bar, sheet), redos 0 are the taps above.
  await app.openEnd();
  const [header, row] = await downloadCsv(page, page.getByRole('button', exact('Usage CSV')));
  const v = (k: string) => Number(row[header.indexOf(k)]);
  expect({ plays: v('plays'), undos: v('undos'), redos: v('redos') }).toEqual({ plays: 4, undos: 2, redos: 0 });
  for (const k of ['edits', 'deletes', 'late_adds', 'subs', 'team_edits', 'quick_plays']) expect(v(k), k).toBe(0);
});
