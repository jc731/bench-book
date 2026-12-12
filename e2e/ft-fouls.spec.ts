import { expect, test, type Page } from '@playwright/test';
import { downloadCsv } from './csv';
import { OPPONENT, TEAM, ui } from './fixture';

/*
 * Free throws with no foul (spec docs/superpowers/specs/2026-12-11-ft-no-foul-design.md): a chip on
 * the live feedback line and a line on the quarter check. Home is the fixture team; Away is #10 and
 * #22. Expected texts are the spec's (Decided 3, 4); nothing here imports from src/.
 */
const exact = (name: string) => ({ name, exact: true });
const dialog = (page: Page) => page.getByRole('dialog');
const CHIP = 'Home shot free throws with no Away foul. Add the foul?';
const chip = (page: Page) => page.getByRole('button', exact(CHIP));
/** Taps the chip and waits out the sheet's 0.4 s tap guard, as a person reading it does. */
async function openSheet(page: Page) {
  await chip(page).click();
  await expect(dialog(page)).toHaveAccessibleName('Away foul?');
  await page.waitForTimeout(450);
}

async function startGame(page: Page) {
  const app = ui(page);
  await page.goto('/');
  await app.fillSetup(OPPONENT, TEAM);
  await app.fillOppRoster([{ number: '10', name: 'Rival Ten' }, { number: '22', name: 'Rival Two' }]);
  await app.startGame();
  return app;
}

test('free throws, then the foul: the chip shows without blocking the second shot and clears when the foul is tapped (Decided 2, 3)', async ({ page }) => {
  const app = await startGame(page);
  // Both shots go in through the open sheet; the chip never stood in the way.
  await app.ft('Player One', true, false);
  await expect(chip(page)).toBeVisible();
  await expect(chip(page)).toHaveText('Away foul?');
  // The foul the usual way: the row's Foul button.
  await app.quickFoul('Away', '10').click();
  await expect(chip(page)).toHaveCount(0);
});

test('the foul, then the free throws: no chip at all (Decided 2)', async ({ page }) => {
  const app = await startGame(page);
  await app.quickFoul('Away', '10').click();
  await app.ft('Player One', true, true);
  await app.expectToast('#4 (Home) FT made');
  await expect(chip(page)).toHaveCount(0);
});

test('the chip charges the foul like the row button, and an ignored chip records nothing (Decided 3; invariants 1, 2)', async ({ page }) => {
  const app = await startGame(page);
  // What a row tap says and does, for #10.
  await app.quickFoul('Away', '10').click();
  const rowText = await page.getByTestId('feedback-text').innerText();
  await app.ft('Player One', true, true); // explained by #10's foul
  await app.score('Player Two', '+2');
  await app.ft('Player One', true); // a second trip, no foul
  await expect(chip(page)).toBeVisible();

  await openSheet(page);
  await expect(dialog(page).getByRole('button')).toHaveText(['#10 Rival Ten', '#22 Rival Two', 'No number', 'Another number', 'No foul to add']);
  await dialog(page).getByRole('button', exact('#22 Rival Two')).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(chip(page)).toHaveCount(0);
  // Invariant 2: the same words as the row tap, for #22.
  await app.expectToast(rowText.replace('#10', '#22'));

  // A third trip, ignored.
  await app.score('Player Two', '+2');
  await app.score('Player Two', '+2');
  await app.score('Player Two', '+2');
  await app.score('Player Two', '+2');
  await app.ft('Player One', false);
  await expect(chip(page)).toBeVisible();

  await app.openEnd();
  const plays = await downloadCsv(page, app.exportButton('Plays CSV'));
  const at = (n: string) => plays[0].indexOf(n);
  // Invariant 1: exactly the plays tapped, the chip's foul being an ordinary FOUL row.
  expect(plays.slice(1).map((r) => `${r[at('team')]} ${r[at('number')]} ${r[at('event')]}`)).toEqual([
    'opp #10 FOUL', 'us #4 FTM', 'us #4 FTM', 'us #00 FG2', 'us #4 FTM', 'opp #22 FOUL',
    'us #00 FG2', 'us #00 FG2', 'us #00 FG2', 'us #00 FG2', 'us #4 FTX',
  ]);
});

test('No foul to add: the chip goes, Undo brings it back, and it stays dismissed through a reload (Decided 3, invariant 6)', async ({ page }) => {
  const app = await startGame(page);
  await app.ft('Player One', true, true);
  await openSheet(page);
  await dialog(page).getByRole('button', exact('No foul to add')).click();
  await expect(chip(page)).toHaveCount(0);
  await app.expectToast('No Away foul to add for those free throws');
  // The bar ignores taps for 0.4 s after the sheet closes; a person's Undo comes later than that.
  await page.waitForTimeout(450);
  await app.undo();
  await expect(chip(page)).toBeVisible();
  await openSheet(page);
  await dialog(page).getByRole('button', exact('No foul to add')).click();
  await expect(chip(page)).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('feedback-text')).toBeVisible();
  await expect(chip(page)).toHaveCount(0);
});

test('what the quarter leaves unexplained shows on its check; a foul added there, or No foul to add, clears it (Decided 4)', async ({ page }) => {
  const app = await startGame(page);
  await app.ft('Player One', true, true);
  await app.score('Player Two', '+2');
  await app.ft('Player One', true);
  await app.endPeriod('Q1');
  // A new quarter: the chip is for the current quarter only, so the check reminder has the slot.
  await expect(chip(page)).toHaveCount(0);
  await app.banner('Q1').click();
  const line = page.getByTestId('ft-foul-line');
  await expect(line.getByText("Home's free throws in Q1 are missing 2 Away fouls.", { exact: true })).toBeVisible();
  // One foul added from the check: one still missing.
  await app.addTheirPlay('Q1', '10', 'Foul');
  await expect(line.getByText("Home's free throws in Q1 are missing 1 Away foul.", { exact: true })).toBeVisible();
  await line.getByRole('button', exact('No foul to add (Away)')).click();
  await expect(line).toHaveCount(0);
  // The check itself is untouched by any of it (spec, invariant 5): 5 points (three free throws made
  // and a +2), and it saves as matched.
  await app.fillCheck('Q1', 5, 0);
  await page.getByRole('button', exact('Save')).click();
  await app.openLog();
  await expect(app.chip('Q1', 'matched')).toBeVisible();
});

test('double taps: the sheet ignores the tap that opened it, and the bar ignores the tap that closed it (code review, 2026-12-11)', async ({ page }) => {
  const app = await startGame(page);
  await app.ft('Player One', true, true);
  // Two taps at the chip's spot: the second lands on the sheet that slid up under it and picks nothing.
  const box = (await chip(page).boundingBox())!;
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  await expect(dialog(page)).toHaveAccessibleName('Away foul?');
  await expect(chip(page)).toHaveCount(1);
  // Two taps on No foul to add: the second lands on the bottom bar and does nothing there.
  await page.waitForTimeout(450);
  const none = (await dialog(page).getByRole('button', exact('No foul to add')).boundingBox())!;
  await page.mouse.dblclick(none.x + none.width / 2, none.y + none.height / 2);
  await expect(dialog(page)).toHaveCount(0);
  await app.expectToast('No Away foul to add for those free throws');
  await expect(page.getByRole('heading', exact('Book'))).toHaveCount(0);
  await expect(page.getByRole('navigation').getByRole('button', exact('End Q1'))).toBeVisible();
});

test('Another number is offered only while that team is still asked for numbers (code review, 2026-12-11)', async ({ page }) => {
  const app = await startGame(page);
  await app.ft('Player One', true);
  await openSheet(page);
  await dialog(page).getByRole('button', exact('Another number')).click();
  // The team's own play sheet: Foul, then Stop asking this game records it with no number.
  await expect(dialog(page)).toHaveAccessibleName('Away');
  await dialog(page).getByRole('button', exact('Foul')).click();
  await dialog(page).getByRole('button', exact('Stop asking this game')).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(chip(page)).toHaveCount(0);
  await app.score('Player Two', '+2');
  await app.ft('Player One', true);
  await openSheet(page);
  await expect(dialog(page).getByRole('button')).toHaveText(['#10 Rival Ten', '#22 Rival Two', 'No number', 'No foul to add']);
});
