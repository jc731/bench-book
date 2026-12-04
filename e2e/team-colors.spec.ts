import { expect, test, type Page } from '@playwright/test';
import { OPPONENT, TEAM, ui } from './fixture';

/*
 * Team colors experiment (1.5.1, owner 2026-12-04): a team's color fills its half's header and a stripe
 * on the outer edge; the rows keep their own colors (docs/colors.md, Team color row). Invented names only;
 * nothing here imports from src/, so the palette's hex values are restated from src/ui/team-colors.ts.
 */
const exact = (name: string) => ({ name, exact: true });
const MAROON = 'rgb(122, 31, 43)'; // #7a1f2b
const GOLD = 'rgb(242, 184, 0)'; // #f2b800

async function start(page: Page) {
  await page.goto('/');
  const app = ui(page);
  await app.fillSetup(OPPONENT, TEAM);
  await app.fillOppRoster(['21', '22', '23', '24', '25'].map((number) => ({ number })));
  await app.startGame();
  return app;
}

async function pick(page: Page, group: 'Our color' | 'Their color', color: string) {
  await page.getByRole('radiogroup', exact(group)).getByRole('radio', exact(color)).click();
}

const header = (page: Page, side: 'Home' | 'Away') => page.getByRole('region', exact(side)).getByTestId('half-header');
const rowBg = (page: Page, side: 'Home' | 'Away') =>
  page.getByRole('region', exact(side)).getByRole('group').first().evaluate((el) => getComputedStyle(el).backgroundColor);

test('team colors: none by default; picked colors fill each header and outer stripe, rows unchanged', async ({ page }) => {
  const app = await start(page);
  const before = { home: await rowBg(page, 'Home'), away: await rowBg(page, 'Away') };
  await expect(page.locator('[data-team-color]')).toHaveCount(0); // off by default: today's look

  await page.getByRole('navigation').getByRole('button', exact('More')).click();
  await page.getByRole('dialog').getByRole('button', exact('Experiments')).click();
  await expect(page.getByRole('radiogroup', exact('Our color')).getByRole('radio', exact('None'))).toHaveAttribute('aria-checked', 'true');
  await pick(page, 'Our color', 'Maroon');
  await pick(page, 'Their color', 'Gold');
  await expect(page.getByRole('radiogroup', exact('Our color')).getByRole('radio', exact('Maroon'))).toHaveAttribute('aria-checked', 'true');
  await page.screenshot({ path: test.info().outputPath('experiments.png') });
  await page.getByRole('button', exact('Back')).click();

  // We are Home (fillSetup), on the left; they are Away, on the right.
  await expect(header(page, 'Home')).toHaveCSS('background-color', MAROON);
  await expect(header(page, 'Home')).toHaveCSS('color', 'rgb(255, 255, 255)');
  await expect(header(page, 'Away')).toHaveCSS('background-color', GOLD);
  await expect(header(page, 'Away')).toHaveCSS('color', 'rgb(2, 6, 24)'); // slate-950: gold needs dark text
  await expect(page.getByRole('region', exact('Home'))).toHaveCSS('border-left-color', MAROON);
  await expect(page.getByRole('region', exact('Away'))).toHaveCSS('border-right-color', GOLD);
  // Identity only: the rows keep their fills (docs/colors.md).
  expect(await rowBg(page, 'Home')).toBe(before.home);
  expect(await rowBg(page, 'Away')).toBe(before.away);

  // Team fouls near the bonus: a dark pill with amber text in a colored header (amber fill vanished on gold).
  for (let i = 0; i < 4; i++) await app.quickFoul('Away', '21').click({ delay: 50 }).then(() => page.waitForTimeout(450));
  const fouls = header(page, 'Away').getByText('Team fouls 4', { exact: true });
  await expect(fouls).toHaveCSS('color', 'oklch(0.879 0.169 91.605)'); // amber-300
  await expect(fouls).toHaveCSS('background-color', 'oklch(0.129 0.042 264.695)'); // slate-950
  await page.screenshot({ path: test.info().outputPath('live.png') });

  // Kept on reload; None goes back to today's look.
  await page.reload();
  await expect(header(page, 'Home')).toHaveCSS('background-color', MAROON);
  await page.getByRole('navigation').getByRole('button', exact('More')).click();
  await page.getByRole('dialog').getByRole('button', exact('Experiments')).click();
  await pick(page, 'Our color', 'None');
  await pick(page, 'Their color', 'None');
  await page.getByRole('button', exact('Back')).click();
  await expect(page.locator('[data-team-color]')).toHaveCount(0);
});
