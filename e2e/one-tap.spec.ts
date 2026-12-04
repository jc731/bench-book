import { expect, test, type Page } from '@playwright/test';
import { downloadCsv } from './csv';
import { colorContrast, OPPONENT, TEAM, ui, type Side } from './fixture';

/*
 * 1.1 one-tap rows: the spec's Invariants 1-7 (docs/superpowers/specs/2026-11-24-one-tap-rows-design.md)
 * plus the review focus points of the build plan. Timing tests run on Playwright's fake clock, frozen
 * after Start game so only `runFor` moves it. Nothing here imports from src/; invented names only.
 * Preact runs an effect after the next frame, which on the frozen clock is the first few ms of the
 * next `runFor`. The 1.3 swap beat (SWAP_BEAT_MS, 500 ms) starts in a layout effect, at the tap's own
 * render, so a swap shows 500 ms after the tap; the slide (SLIDE_MS, 250 ms) runs on requestAnimationFrame,
 * which the fake clock drives too. 1.3 sources: docs/superpowers/specs/2026-11-30-1-3-batch-design.md
 * §1 and its invariants 1-5.
 */
const exact = (name: string) => ({ name, exact: true });
const savedGame = (page: Page) => page.evaluate(() => localStorage.getItem('benchbook:game'));
const score = (page: Page, home: number, away: number) => expect(page.getByLabel(`Score Home ${home}, Away ${away}`)).toBeVisible();
/** A half's rows in display order, as their group labels read (`Home #4, on floor`). */
const order = (page: Page, side: Side) =>
  ui(page).half(side).getByRole('group').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')!.replace(/^(Home|Away) #(\S+),.*$/, '$2')));
/** Records the `behavior` of every scrollTo call from now on (the swap's scroll to top passes 'auto' or 'smooth'). */
const spyScrollTo = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __scrolls: string[] };
    w.__scrolls = [];
    const orig = Element.prototype.scrollTo;
    Element.prototype.scrollTo = function (this: Element, ...a: unknown[]) {
      w.__scrolls.push(String((a[0] as ScrollToOptions | undefined)?.behavior));
      return (orig as (...x: unknown[]) => void).apply(this, a);
    } as typeof Element.prototype.scrollTo;
  });
const scrollBehaviors = (page: Page) => page.evaluate(() => (window as unknown as { __scrolls: string[] }).__scrolls);
const listOf = (page: Page, side: Side) => ui(page).half(side).getByTestId('row-list');
/** Every row's computed transform on a half, keyed by number. */
const transforms = (page: Page, side: Side) =>
  ui(page).half(side).getByRole('group').evaluateAll((els) =>
    Object.fromEntries(els.map((el) => [el.getAttribute('aria-label')!.replace(/^(Home|Away) #(\S+),.*$/, '$2'), getComputedStyle(el).transform])));
/** The rows a list shows, scrolled to its foot by script (not a wheel or touch). */
const scrollToFoot = (page: Page, side: Side) => listOf(page, side).evaluate((el) => el.scrollTo({ top: el.scrollHeight }));

/** Setup with `home` players numbered 10.. and, when `away` is given, that many opponents numbered 30.. . */
async function setup(page: Page, home: number, away?: number) {
  await page.clock.install({ time: new Date('2026-11-24T18:00:00') });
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
/** Stops fake time; from here only `page.clock.runFor` moves it. */
const freeze = (page: Page) => page.clock.pauseAt(new Date('2026-11-24T19:00:00'));

/** The scripted 7-player game (fixture ROSTER: #4 #00 #0 #12 #23 on the floor, #31 and #44 on the bench). */
async function startSeven(page: Page, away = false) {
  await page.clock.install({ time: new Date('2026-11-24T18:00:00') });
  await page.goto('/');
  const app = ui(page);
  await app.fillSetup(OPPONENT, TEAM);
  if (away) await app.fillOppRoster(['21', '22', '23', '24', '25'].map((number) => ({ number })));
  await app.startGame();
  return app;
}

async function playsCsv(page: Page) {
  const app = ui(page);
  await app.openEnd();
  const [header, ...plays] = await downloadCsv(page, app.exportButton('Plays CSV'));
  return { header, plays };
}

test('row +2 and popup +2 save the same event; so do Foul and Foul (inv. 1)', async ({ page }) => {
  const app = await startSeven(page);
  // Inv. 1: type, side, player and period match between a play by row and the same play by popup.
  await app.quick2('Home', '4').click();
  await app.score('Player One', '+2');
  await app.quickFoul('Home', '4').click();
  await app.foul('Player One');
  const { header, plays } = await playsCsv(page);
  const c = (name: string) => {
    const i = header.indexOf(name);
    expect(i, `Plays CSV has a "${name}" column`).toBeGreaterThanOrEqual(0); // -1 would compare undefined to undefined
    return i;
  };
  const key = (r: string[]) => ['event', 'side', 'team', 'number', 'player', 'period'].map((k) => r[c(k)]).join('|');
  expect(plays).toHaveLength(4);
  expect(key(plays[0])).not.toMatch(/(^|\|)(\||$)/); // no empty field in the key, so equal keys are not two blanks
  expect(key(plays[0])).toBe(key(plays[1])); // +2: row, then popup
  expect(key(plays[2])).toBe(key(plays[3])); // Foul: row, then popup
  expect(plays[0][c('event')]).toBe('FG2');
  expect(plays[2][c('event')]).toBe('FOUL');
  expect(plays[0][c('number')]).toBe('#4'); // spec 6, inv. 9: written with its #; not an empty cell on both sides
});

test('one row tap is one play and one tap (inv. 2)', async ({ page }) => {
  const app = await startSeven(page);
  await page.evaluate(() => {
    (window as unknown as { __clicks: number }).__clicks = 0;
    document.addEventListener('click', (e) => {
      if ((e.target as Element).closest('button')) (window as unknown as { __clicks: number }).__clicks++;
    }, true);
  });
  await app.quick2('Home', '4').click(); // the one tap under test
  await app.openEnd(); // More, Final / export: 2 taps
  const rows = await downloadCsv(page, page.getByRole('button', exact('Usage CSV'))); // the click on it: 1 tap
  const [header, row] = rows;
  const v = (k: string) => Number(row[header.indexOf(k)]);
  expect(v('plays')).toBe(1); // inv. 2: once in `plays`
  expect(v('taps')).toBe(1 + 2 + 1); // inv. 2 and the D8 counting rule: the row tap, two to open the export, the Usage click
  expect(await page.evaluate(() => (window as unknown as { __clicks: number }).__clicks)).toBe(v('taps')); // independent tally
});

test('a double tap records once; another player in the window records (inv. 3)', async ({ page }) => {
  const app = await startSeven(page);
  await freeze(page);
  await app.quick2('Home', '4').dblclick(); // same side + player + play within 400 ms
  await score(page, 2, 0);
  await page.clock.runFor(1000); // clear the window
  await app.quick2('Home', '4').click();
  await score(page, 4, 0);
  await page.clock.runFor(100); // inside the window, but a different player
  await app.quick2('Home', '00').click();
  await score(page, 6, 0);
  await page.clock.runFor(100); // a different play by the same player also records
  await app.quickFoul('Home', '00').click();
  await expect(app.card('Player Two')).toHaveAccessibleName('#00, 2 points, 1 foul, more plays');
});

test('the double-tap window is 400 ms: a repeat at +300 is dropped, at +500 records (inv. 3, DOUBLE_TAP_MS)', async ({ page }) => {
  const app = await startSeven(page);
  await freeze(page);
  await app.quick2('Home', '4').click();
  await score(page, 2, 0);
  await page.clock.runFor(300); // spec inv. 3: inside 400 ms
  await app.quick2('Home', '4').click();
  await score(page, 2, 0); // dropped
  await page.clock.runFor(1000); // clear the window
  await app.quick2('Home', '4').click();
  await score(page, 4, 0);
  await page.clock.runFor(500); // past 400 ms
  await app.quick2('Home', '4').click();
  await score(page, 6, 0); // records
});

test('a dropped double tap does not flash: the flash ends 400 ms after the tap that recorded (inv. 3, FLASH_TAP_MS)', async ({ page }) => {
  const app = await startSeven(page);
  await freeze(page);
  const row = app.row('Home', '4');
  await app.quick2('Home', '4').click();
  await expect(row).toHaveAttribute('data-flash', '1');
  await page.clock.runFor(300); // inside the double-tap window: this tap is dropped
  await app.quick2('Home', '4').click();
  await page.clock.runFor(150); // 450 ms after the recorded tap; a flash re-armed by the dropped tap would last to 700
  await expect(row).not.toHaveAttribute('data-flash', '1');
  await score(page, 2, 0); // and the dropped tap recorded nothing
});

test('an out row opens the popup and records nothing (inv. 4)', async ({ page }) => {
  const app = await startSeven(page);
  await freeze(page);
  for (let i = 0; i < 5; i++) {
    await app.quickFoul('Home', '4').click();
    await page.clock.runFor(500); // past the double-tap window, so each tap records
  }
  await expect(app.card('Player One')).toHaveAccessibleName('#4, 0 points, 5 fouls, out, more plays');
  const before = await savedGame(page);
  expect(before).not.toBeNull(); // two nulls would compare equal at the end
  await app.quick2('Home', '4').click();
  await expect(page.getByRole('dialog').getByTestId('out-warning')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', exact('Done')).click();
  await app.quickFoul('Home', '4').click(); // the out row's Foul opens it too
  await expect(page.getByRole('dialog').getByTestId('out-warning')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', exact('Done')).click();
  await score(page, 0, 0);
  const afterOut = await savedGame(page);
  expect(afterOut).not.toBeNull();
  expect(afterOut).toBe(before); // nothing recorded
});

test('the swap shows 500 ms after the play: unchanged at +450, changed at +550; it scrolls to top and leaves the saved game alone (inv. 1, 4, 5)', async ({ page }) => {
  const app = await setup(page, 12);
  await freeze(page);
  const list = listOf(page, 'Home');
  expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await scrollToFoot(page, 'Home');
  const before = await order(page, 'Home');
  expect(before.slice(0, 5)).toEqual(['10', '11', '12', '13', '14']);
  await app.quick2('Home', '21').click(); // the last bench player, below the fold
  const saved = await savedGame(page);
  expect(saved, 'a game is saved after the tap').not.toBeNull(); // two nulls would compare equal below
  await page.clock.runFor(450);
  expect(await order(page, 'Home')).toEqual(before); // inv. 1: not yet at 450 ms
  await page.clock.runFor(100);
  expect((await order(page, 'Home')).slice(0, 5)).toContain('21'); // inv. 1: changed at 550 ms
  await expect(app.half('Home').getByTestId('swap-status')).toHaveText('#21 moved up');
  // Inv. 4 / spec §1.3: the reorder alone leaves 0, so the old position is restored first and the
  // scrollTo effect carries it there. Deleting that effect leaves the list at the old position.
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(0);
  await page.clock.runFor(2000); // past the slide (250 ms) and the swap flash (1 s)
  const after = await savedGame(page);
  expect(after).not.toBeNull();
  expect(JSON.parse(after!)).toEqual(JSON.parse(saved!)); // inv. 5: display order never changes the saved game
});

test('two plays on one half 300 ms apart make one swap, 500 ms after the first, and both moved-up rows flash (inv. 2)', async ({ page }) => {
  const app = await setup(page, 12);
  await freeze(page);
  const before = await order(page, 'Home');
  await app.quick2('Home', '21').click();
  await page.clock.runFor(300);
  await app.quick2('Home', '20').click(); // 300 ms later: inside the beat, so it must not push the deadline back
  await page.clock.runFor(150); // 450 ms after the first
  expect(await order(page, 'Home')).toEqual(before);
  await page.clock.runFor(100); // 550 ms after the first, 250 after the second: a restarted timer would wait to 800
  const top = (await order(page, 'Home')).slice(0, 5);
  expect(top).toContain('21');
  expect(top).toContain('20');
  await expect(app.half('Home').getByTestId('swap-status')).toHaveText('#21 and #20 moved up'); // one swap names both, in top-five order: #21 played first, so took #10's slot
  // At 750 ms #20's own tap flash (FLASH_TAP_MS 400 from 300) is over; the swap's (FLASH_SWAP_MS 1 s) is not.
  await page.clock.runFor(200);
  await expect(app.row('Home', '21')).toHaveAttribute('data-flash', '1');
  await expect(app.row('Home', '20')).toHaveAttribute('data-flash', '1');
});

test('taps and a list scroll during the beat do not delay the swap (inv. 2)', async ({ page }) => {
  const app = await setup(page, 12);
  await freeze(page);
  const before = await order(page, 'Home');
  const list = listOf(page, 'Home');
  await app.quick2('Home', '21').click();
  await page.clock.runFor(150);
  await page.mouse.click(195, 12); // the score in the strip: a touch, not a button (it restarted the 1.1 wait)
  const box = (await list.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 200); // a hand scroll of the list
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await page.clock.runFor(150);
  await page.mouse.click(195, 12);
  await page.clock.runFor(150); // 450 ms after the play
  expect(await order(page, 'Home')).toEqual(before);
  await page.clock.runFor(100); // 550 ms
  expect((await order(page, 'Home')).slice(0, 5)).toContain('21');
});

test("the other half's play during the beat does not move this half's deadline (Review Focus 1)", async ({ page }) => {
  const app = await setup(page, 12, 12);
  await freeze(page);
  const home = await order(page, 'Home');
  const away = await order(page, 'Away');
  await app.quick2('Home', '21').click();
  await page.clock.runFor(300);
  await app.quick2('Away', '41').click(); // Away's own beat runs from here, to 800
  await page.clock.runFor(250); // 550 ms after Home's play
  expect((await order(page, 'Home')).slice(0, 5)).toContain('21');
  expect(await order(page, 'Away')).toEqual(away); // 250 ms into Away's beat: not yet
  await page.clock.runFor(300); // 550 ms after Away's play
  expect((await order(page, 'Away')).slice(0, 5)).toContain('41');
  expect(home).not.toEqual(await order(page, 'Home')); // the comparison above was against a real change
});

test('the moved rows slide: a transform shortly after the swap, none once SLIDE_MS has passed (spec §1.2)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const app = await setup(page, 12);
  await freeze(page);
  await app.quick2('Home', '21').click();
  await page.clock.runFor(520); // the swap landed at 500; 20 ms into the 250 ms slide
  const mid = await transforms(page, 'Home');
  expect(mid['21'], '#21 slides up from its old place').not.toBe('none');
  expect(mid['10'], '#10, the longest-idle top row, slides down to #21\'s old place').not.toBe('none');
  expect(mid['11'], 'a row that did not move has no transform').toBe('none');
  await page.clock.runFor(300); // 820 ms: SLIDE_MS (250) after the swap has passed
  const end = await transforms(page, 'Home');
  expect(Object.values(end).every((t) => t === 'none'), JSON.stringify(end)).toBe(true);
});

test('with reduced motion no row has a transform during the swap (inv. 3)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const app = await setup(page, 12);
  await freeze(page);
  await app.quick2('Home', '21').click();
  await page.clock.runFor(510);
  await expect(app.half('Home').getByTestId('swap-status')).toHaveText('#21 moved up'); // the swap did land
  for (const at of [510, 600, 700]) {
    const all = await transforms(page, 'Home');
    expect(Object.values(all).every((t) => t === 'none'), `at +${at} ms: ${JSON.stringify(all)}`).toBe(true);
    if (at < 700) await page.clock.runFor(at === 510 ? 90 : 100);
  }
});

test('with reduced motion the swap jumps the list to the top at once (spec: smooth unless reduced motion)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const app = await setup(page, 12);
  await freeze(page);
  const list = listOf(page, 'Home');
  await list.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
  await spyScrollTo(page); // after the setup scroll, so only the swap's call is recorded
  await app.quick2('Home', '21').click();
  await page.clock.runFor(550); // retimed from 2100 in 1.3: SWAP_BEAT_MS
  await expect(app.half('Home').getByTestId('swap-status')).toHaveText('#21 moved up');
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(0);
  // Spec "The list and the swap": reduced motion jumps instead of animating. The end state is 0 either way,
  // so the call's behavior is what tells 'auto' from 'smooth'.
  expect(await scrollBehaviors(page)).toEqual(['auto']);
});

test('without reduced motion the swap scrolls smoothly (spec: smooth unless reduced motion)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const app = await setup(page, 12);
  await freeze(page);
  const list = listOf(page, 'Home');
  await list.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
  await spyScrollTo(page);
  await app.quick2('Home', '21').click();
  await page.clock.runFor(550); // retimed from 2100 in 1.3: SWAP_BEAT_MS
  await expect(app.half('Home').getByTestId('swap-status')).toHaveText('#21 moved up');
  expect(await scrollBehaviors(page)).toEqual(['smooth']);
});

// 20: the roster cap was dropped (owner, 2026-12-04); a long roster still keeps the controls in view.
for (const n of [10, 15, 20]) {
  test(`${n} players a side: controls in view, nothing scrolls sideways (inv. 6)`, async ({ page }) => {
    const app = await setup(page, n, n);
    await app.expectControlsInView();
    expect(await page.evaluate(() => [innerWidth, innerHeight])).toEqual([390, 664]); // the spec's viewport
  });
}

test('20 players a side: the last row records, and the Book CSV has all 20 rows a side', async ({ page }) => {
  const app = await setup(page, 20, 20);
  // The last row of each half (#29 Home, #49 Away; setup numbers from 10 and 30) is reached by scrolling.
  await app.quick2('Home', '29').click();
  await app.quick2('Away', '49').click();
  await expect(page.getByLabel('Score Home 2, Away 2', { exact: true })).toBeVisible();
  await app.openEnd();
  const rows = await downloadCsv(page, app.exportButton('Book CSV'));
  const players = (n: number) => rows.filter((r) => r[2] === `#${n}`);
  for (let i = 0; i < 20; i++) {
    expect(players(10 + i)).toHaveLength(1);
    expect(players(30 + i)).toHaveLength(1);
  }
  expect(players(29)[0].at(-1)).toBe('2'); // TP: the one +2
  expect(players(49)[0].at(-1)).toBe('2');
});

test('no opponent roster: Away has no rows and its controls are in view (inv. 6)', async ({ page }) => {
  const app = await startSeven(page);
  await expect(app.half('Away').getByRole('group')).toHaveCount(0);
  await app.expectControlsInView();
});

// Replaces 'the swap guard holds that half\'s row buttons for 500 ms only (inv. 7)' (retimed in 1.3, then
// narrowed to the moved rows by the 2026-11-30 ruling, spec §1.4): the old test tapped a row that did
// not move and expected it dropped, which is the data loss the ruling removes.
test('the swap guard holds only the rows that moved, for 500 ms (inv. 7, spec §1.4)', async ({ page }) => {
  const app = await startSeven(page, true);
  await freeze(page);
  await app.quick2('Home', '44').click(); // a bench player: after the beat #44 moves up and another row moves down
  await page.clock.runFor(550); // the swap was drawn at 500: 50 ms ago
  await expect(app.half('Home').getByTestId('swap-status')).toHaveText('#44 moved up');
  await score(page, 2, 0);
  await app.quick2('Home', '4').click(); // #4 moved down: guarded, nothing recorded
  await score(page, 2, 0);
  await app.quick2('Home', '23').click(); // #23 did not move: records at once (the catch-up case)
  await score(page, 4, 0);
  await app.quick2('Away', '21').click();
  await score(page, 4, 2); // Away half unaffected
  await app.card('Player Two').click(); // the number area always works
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', exact('Done')).click();
  await page.clock.runFor(500); // 500 ms+ after the swap
  await app.quick2('Home', '4').click();
  await score(page, 6, 2);
});

test('a sub recorded during a running slide leaves every row\'s transform none on the next frame (spec §1.5)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const app = await setup(page, 12);
  await freeze(page);
  await app.quick2('Home', '21').click();
  await page.clock.runFor(520); // 20 ms into the 250 ms slide
  const mid = await transforms(page, 'Home');
  expect(Object.values(mid).some((t) => t !== 'none'), 'the slide is running').toBe(true);
  // #10 comes out (six are on the floor after the bench play); the sub changes the order at once.
  await app.half('Home').getByRole('button', { name: /^#10,/ }).click();
  await page.getByRole('dialog').getByRole('button', exact('#10 comes out')).click();
  await page.getByRole('dialog').getByRole('button', { name: /^#15(,| |$)/ }).click();
  await page.getByRole('dialog').getByRole('button', exact('Done')).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.clock.runFor(20);
  const after = await transforms(page, 'Home');
  expect(Object.values(after).every((t) => t === 'none'), JSON.stringify(after)).toBe(true);
});

test('row +2 then Undo leaves the game as before (Review Focus 1)', async ({ page }) => {
  const app = await startSeven(page);
  await freeze(page);
  await app.quick2('Home', '4').click();
  const afterRow = await page.getByTestId('feedback-text').textContent();
  await score(page, 2, 0);
  await app.undo();
  const undoneRow = await page.getByTestId('feedback-text').textContent();
  await score(page, 0, 0);
  await page.clock.runFor(1000);
  await app.score('Player One', '+2'); // the same play by popup
  const afterPopup = await page.getByTestId('feedback-text').textContent();
  await app.undo();
  const undonePopup = await page.getByTestId('feedback-text').textContent();
  await score(page, 0, 0);
  expect(afterRow).toBe(afterPopup);
  expect(undoneRow).toBe(undonePopup);
  expect(afterRow).toMatch(/#4/); // the toast names the player, so the comparison is not of two blanks
});

test('after a hand scroll, a bench row\'s +2 swap brings the list to the top (inv. 4; replaced the 1.1 5 s hold)', async ({ page }) => {
  const app = await setup(page, 12);
  await freeze(page);
  const list = listOf(page, 'Home');
  const box = (await list.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 300);
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await app.quick2('Home', '21').click();
  await page.clock.runFor(550);
  await expect(app.half('Home').getByTestId('swap-status')).toHaveText('#21 moved up');
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(0); // spec §1.3: even after a hand scroll
});

test('a wrong bench +2 then Undo: the revert swap leaves the list where the scorer has it (inv. 4)', async ({ page }) => {
  const app = await setup(page, 12);
  await freeze(page);
  const list = listOf(page, 'Home');
  const before = await order(page, 'Home');
  await scrollToFoot(page, 'Home');
  await app.quick2('Home', '21').click(); // the wrong player
  await page.clock.runFor(550);
  await expect(app.half('Home').getByTestId('swap-status')).toHaveText('#21 moved up');
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBe(0); // the play's swap scrolled up
  await scrollToFoot(page, 'Home'); // back down to the bench, by script so no 1.1 hand-scroll hold could explain the result
  const held = await list.evaluate((el) => el.scrollTop);
  expect(held).toBeGreaterThan(0);
  await spyScrollTo(page);
  await app.undo();
  await page.clock.runFor(550);
  expect(await order(page, 'Home')).toEqual(before); // the Undo's revert swap did land
  expect(await scrollBehaviors(page)).toEqual([]); // spec §1.3: a swap from Undo never scrolls
  expect(await list.evaluate((el) => el.scrollTop)).toBe(held); // and the reorder did not drop it to 0
});

test('Undo of a play that caused no swap leaves scrollTop unchanged (Review Focus 5)', async ({ page }) => {
  const app = await setup(page, 12);
  await freeze(page);
  const list = listOf(page, 'Home');
  const before = await order(page, 'Home');
  await app.quick2('Home', '10').click(); // a top-five row: no swap
  await page.clock.runFor(550);
  expect(await order(page, 'Home')).toEqual(before);
  // Scrolled after the tap: clicking a row scrolls it into view, so a scroll set before it would not hold.
  await list.evaluate((el) => el.scrollTo({ top: 100 }));
  const held = await list.evaluate((el) => el.scrollTop);
  expect(held).toBeGreaterThan(0);
  await spyScrollTo(page);
  await app.undo();
  await page.clock.runFor(1000);
  expect(await order(page, 'Home')).toEqual(before);
  expect(await scrollBehaviors(page)).toEqual([]);
  expect(await list.evaluate((el) => el.scrollTop)).toBe(held);
});

test("a bench player's number-area sheet stays open while their swap lands (Review Focus 2)", async ({ page }) => {
  const app = await setup(page, 12);
  await freeze(page);
  await app.half('Home').getByRole('button', { name: /^#21,/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', exact('FT made')).click(); // a free throw keeps the sheet open for the second shot
  await score(page, 1, 0);
  await page.clock.runFor(550);
  await expect(app.half('Home').getByTestId('swap-status')).toHaveText('#21 moved up');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', exact('FT made')).click(); // and it still records
  await score(page, 2, 0);
});

test('the first live screen shows the row tip once per device', async ({ page }) => {
  await startSeven(page);
  const line = page.getByTestId('feedback-text');
  await expect(line).toHaveText('Tap a number for 3s, free throws and fixes.');
  await page.getByRole('navigation').getByRole('button', exact('More')).click();
  await page.getByRole('button', exact('New game')).click();
  await page.getByRole('button', exact('Discard and start new')).click();
  await page.getByRole('button', exact('Start game')).click();
  await expect(page.getByLabel('Score Home 0, Away 0')).toBeVisible();
  await expect(line).not.toHaveText('Tap a number for 3s, free throws and fixes.');
});

/** Five row Fouls on a player, past the double-tap window each time. */
async function foulOut(page: Page, side: Side, number: string) {
  for (let i = 0; i < 5; i++) {
    await ui(page).quickFoul(side, number).click();
    await page.clock.runFor(500);
  }
}

test('a foul-out leaves the row order unchanged, during and after the beat', async ({ page }) => {
  const app = await setup(page, 12);
  await freeze(page);
  const before = await order(page, 'Home');
  await foulOut(page, 'Home', '12'); // a top-block player, by row Foul
  await expect(app.half('Home').getByRole('button', { name: /^#12, .*, out, more plays$/ })).toBeVisible();
  expect(await order(page, 'Home')).toEqual(before); // a foul-out moves no row
  await page.clock.runFor(600); // retimed from 2100 in 1.3: past SWAP_BEAT_MS
  expect(await order(page, 'Home')).toEqual(before); // and the settled order is the same: the out player holds its place
});

test("an out row's ring stays readable while a swap flashes it", async ({ page }) => {
  const app = await setup(page, 12, 12);
  await freeze(page);
  // An out player in the top block is the one a bench player's play displaces, so it is flashed by the swap.
  await foulOut(page, 'Home', '12');
  await foulOut(page, 'Away', '32');
  await app.quick2('Home', '21').click();
  await app.quick2('Away', '41').click();
  await page.clock.runFor(550); // both halves swap (retimed from 2100 in 1.3: SWAP_BEAT_MS)
  for (const [side, out, up] of [['Home', '12', '21'], ['Away', '32', '41']] as const) {
    await expect(app.half(side).getByTestId('swap-status')).toHaveText(`#${up} moved up`);
    const row = app.row(side, out);
    await expect(row).toHaveAttribute('data-flash', '1'); // the swap flashes the displaced out row
    expect(await colorContrast(row, 'ringColor')).toBeGreaterThanOrEqual(3); // WCAG non-text 3:1 during the flash
  }
});

test('two-digit points clear the +2 button and the jersey number (1.1.1, owner: "score is bumping against the +2")', async ({ page }) => {
  // Spec "The row": points are set apart from the number; the owner saw them touch +2 on a phone.
  const app = await startSeven(page, true);
  await freeze(page);
  for (const [side, n] of [['Home', '00'], ['Away', '24']] as const) {
    for (let i = 0; i < 6; i++) {
      await app.quick2(side, n).click();
      await page.clock.runFor(500); // past the 400 ms double-tap window
    }
    const r = app.row(side, n);
    const area = r.getByRole('button', { name: new RegExp(`^#${n},`) });
    await expect(area).toHaveAccessibleName(`#${n}, 12 points, 0 fouls, more plays`);
    const num = (await area.getByText(n, { exact: true }).boundingBox())!;
    const pts = (await area.getByText('12', { exact: true }).boundingBox())!;
    const plus = (await app.quick2(side, n).boundingBox())!;
    expect(pts.x + pts.width).toBeLessThanOrEqual(plus.x - 4);
    expect(pts.x).toBeGreaterThanOrEqual(num.x + num.width + 3);
  }
});
