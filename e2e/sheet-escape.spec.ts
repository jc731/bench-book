/**
 * Escape closes a sheet even when pressed the moment it opens.
 *
 * Found twice: the 1.2.1 release gate (quarter-checks.spec.ts, 1 run of 112) and the 1.4 fix wave
 * (about half the runs of a new test), each time a sheet still open after an early Escape. The sheet
 * added its key listener in an effect that runs after paint, so a key pressed as soon as the dialog
 * was visible could arrive first. Invented names only.
 */
import { expect, test } from '@playwright/test';

test('Escape pressed right after a sheet opens closes it, every time', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Player 1 number', { exact: true }).fill('4');
  await page.getByLabel('Player 1 name', { exact: true }).fill('Player One');
  await page.getByRole('button', { name: 'Start game' }).click();
  const more = page.getByRole('navigation').getByRole('button', { name: 'More', exact: true });
  // 20 rounds: the race lost about half the time before the fix, so 20 passes is not luck.
  for (let i = 0; i < 20; i++) {
    await more.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 1000 });
  }
});
