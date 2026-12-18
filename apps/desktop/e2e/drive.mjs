/**
 * Drives the production build of the UI in Chromium with the in-memory storage adapter (the browser fallback) and
 * saves screenshots to docs/screenshots/. Not part of `bun run check`: it needs a content build and Playwright.
 *
 *   bun run build                      # bundles content and builds dist/
 *   node e2e/drive.mjs                 # starts `vite preview`, drives it, writes screenshots
 *   node e2e/builder.mjs               # the creation wizard, level-up, homebrew, inventory and modes
 *
 * Environment: BASE_URL to drive an already running server instead; SHOTS to change the screenshot folder.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { appDir, launch, switchMode } from './harness.mjs';

const { base, page, errors, shot, close } = await launch();

const fixtureDir = mkdtempSync(join(tmpdir(), 'pf2e-e2e-'));
const fixture = join(fixtureDir, 'imported-ironfist.json');
execFileSync('bun', ['e2e/make-fixture.ts', fixture], { cwd: appDir, stdio: 'inherit' });

try {
  const started = Date.now();
  await page.goto(base);
  await page.getByRole('button', { name: 'Use an in-memory library' }).waitFor();
  await shot('01-first-run.png');

  await page.getByRole('button', { name: 'Use an in-memory library' }).click();
  const t0 = Date.now();
  await page.getByRole('heading', { name: 'Characters' }).waitFor();
  console.log(`library ready (content for the default books loaded) ${Date.now() - t0} ms after choosing it`);

  // Roll a few random characters (the generator fills every level-1 choice); it lives in the page's ⋯ menu.
  for (const [name, role, seed] of [['Valeros', 'Melee', '11'], ['Ezren', 'Spellcaster', '7'], ['Kyra', 'Healer', '3']]) {
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Random character…' }).click();
    await page.getByLabel('Name').fill(name);
    await page.getByRole('combobox', { name: 'Role' }).click();
    await page.getByRole('option', { name: role }).click();
    await page.getByLabel('Seed (optional)').fill(seed);
    const t = Date.now();
    await page.getByRole('button', { name: 'Create' }).click();
    await page.getByTestId('character-name').filter({ hasText: name }).waitFor({ timeout: 30000 });
    await page.getByText('Strikes', { exact: true }).first().waitFor();
    console.log(`created ${name}: sheet shown ${Date.now() - t} ms after Create`);
    await page.getByRole('button', { name: '← Characters' }).click();
  }

  // Import a character file through the file picker.
  await page.locator('input[type="file"]').setInputFiles(fixture);
  await page.getByText('Import complete').waitFor({ timeout: 30000 });
  await page.getByRole('heading', { name: 'Imported Ironfist' }).waitFor();
  await shot('02-character-list.png');

  // A sheet, and a breakdown with situational lines when one is on the sheet.
  await page.locator('[data-character="Ezren"]').getByRole('button', { name: 'Play' }).click();
  await switchMode(page, 'Sheet');
  await page.getByText('Strikes', { exact: true }).first().waitFor();
  await page.mouse.move(0, 0);
  await shot('03-sheet.png');

  const situational = page.locator('button.stat-number:has(.situational)').first();
  const target = (await situational.count()) > 0 ? situational : page.locator('button[data-stat="ac"]');
  await target.hover();
  await page.locator('.mantine-Popover-dropdown:not(.mantine-Select-dropdown)').waitFor();
  await page.waitForTimeout(400);
  await shot('04-sheet-breakdown.png');
  console.log(`breakdown shown for ${await target.getAttribute('data-stat')}`);
  await page.mouse.move(0, 0);

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByText('Diagnostics').waitFor();
  console.log(`diagnostics: first sheet ${await page.getByTestId('ttfs').textContent()}`);
  await shot('05-settings.png');

  await page.getByRole('button', { name: 'About & licences' }).click();
  await page.getByRole('heading', { name: 'Paizo Community Use Policy' }).first().waitFor();
  await shot('06-about.png');

  console.log(`done in ${Date.now() - started} ms`);
  if (errors.length > 0) {
    console.log('page errors:', errors);
    process.exitCode = 1;
  }
} finally {
  await close();
}
