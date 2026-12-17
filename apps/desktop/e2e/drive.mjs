/**
 * Drives the production build of the UI in Chromium with the in-memory storage adapter (the browser fallback) and
 * saves screenshots to docs/screenshots/. Not part of `bun run check`: it needs a content build and Playwright.
 *
 *   bun run build                      # bundles content and builds dist/
 *   node e2e/drive.mjs                 # starts `vite preview`, drives it, writes screenshots
 *
 * Environment: BASE_URL to drive an already running server instead; SHOTS to change the screenshot folder.
 */
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const appDir = resolve(fileURLToPath(new URL('..', import.meta.url)));
const shots = process.env.SHOTS ?? resolve(appDir, '../../docs/screenshots');
mkdirSync(shots, { recursive: true });

async function waitFor(url, ms = 20000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`${url} did not come up`);
}

let server;
let base = process.env.BASE_URL;
if (base === undefined) {
  base = 'http://localhost:4173/';
  server = spawn('npx', ['vite', 'preview', '--port', '4173', '--strictPort'], { cwd: appDir, stdio: 'ignore' });
  await waitFor(base);
}

const fixtureDir = mkdtempSync(join(tmpdir(), 'pf2e-e2e-'));
const fixture = join(fixtureDir, 'imported-ironfist.json');
execFileSync('bun', ['e2e/make-fixture.ts', fixture], { cwd: appDir, stdio: 'inherit' });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
  if (message.text().startsWith('[pf2e-cm]')) console.log(message.text());
});

async function shot(name) {
  const path = join(shots, name);
  await page.screenshot({ path, type: 'png' });
  const kb = Math.round(statSync(path).size / 1024);
  console.log(`screenshot ${name}: ${kb} KB`);
  if (kb > 300) throw new Error(`${name} is ${kb} KB (limit 300)`);
}

try {
  const started = Date.now();
  await page.goto(base);
  await page.getByRole('button', { name: 'Use an in-memory library' }).waitFor();
  await shot('01-first-run.png');

  await page.getByRole('button', { name: 'Use an in-memory library' }).click();
  const t0 = Date.now();
  await page.getByRole('heading', { name: 'Characters' }).waitFor();
  console.log(`library ready (content for the default books loaded) ${Date.now() - t0} ms after choosing it`);

  // Create a few characters through the minimal flow.
  for (const [name, role, seed] of [['Valeros', 'Melee', '11'], ['Ezren', 'Spellcaster', '7'], ['Kyra', 'Healer', '3']]) {
    await page.getByRole('button', { name: 'New character' }).click();
    await page.getByLabel('Name').fill(name);
    await page.getByRole('combobox', { name: 'Role' }).click();
    await page.getByRole('option', { name: role }).click();
    await page.getByLabel('Seed (optional)').fill(seed);
    const t = Date.now();
    await page.getByRole('button', { name: 'Create' }).click();
    await page.getByRole('heading', { name }).waitFor({ timeout: 30000 });
    await page.getByText('Strikes', { exact: true }).waitFor();
    console.log(`created ${name}: sheet shown ${Date.now() - t} ms after Create`);
    await page.getByRole('button', { name: '← Characters' }).click();
  }

  // Import a character file through the file picker.
  await page.locator('input[type="file"]').setInputFiles(fixture);
  await page.getByText('Import complete').waitFor({ timeout: 30000 });
  await page.getByRole('heading', { name: 'Imported Ironfist' }).waitFor();
  await shot('02-character-list.png');

  // A sheet, and a breakdown with situational lines when one is on the sheet.
  await page.locator('.mantine-Card-root', { hasText: 'Ezren' }).getByRole('button', { name: 'Open sheet' }).click();
  await page.getByText('Strikes', { exact: true }).waitFor();
  await page.mouse.move(0, 0);
  await shot('03-sheet.png');

  const situational = page.locator('button.stat-number:has(.situational)').first();
  const target = (await situational.count()) > 0 ? situational : page.locator('button[data-stat="ac"]');
  await target.hover();
  await page.locator('.mantine-Popover-dropdown').waitFor();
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
  await browser.close();
  server?.kill();
}
