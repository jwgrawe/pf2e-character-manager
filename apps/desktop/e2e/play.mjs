/**
 * Play mode end to end, in the production build with the browser library kept in localStorage (`?persist`), so a
 * reload is a restart: import the sample homebrew and a Gnome Wizard wearing the HB-3 slime, take fire damage (the
 * slime's weakness applies), add frightened 2 and see AC and Will drop, cast a spell from a slot, spend focus and
 * hero points, Rest, do daily preparations switching the slime's mode, mark her to open at start-up, then reload
 * and check she opens and it was all kept, and
 * restore the imported version from the character's history.
 * Saves screenshots 13, 14 and 28.
 *
 *   bun run build && node e2e/play.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { appDir, launch, switchMode } from './harness.mjs';

const fixtureDir = mkdtempSync(join(tmpdir(), 'pf2e-play-'));
const fixture = join(fixtureDir, 'tilly.json');
execFileSync('bun', ['e2e/make-play-fixture.ts', fixture], { cwd: appDir, stdio: 'inherit' });

const { base, page, errors, shot, close } = await launch();
const started = Date.now();
const log = (text) => console.log(`${((Date.now() - started) / 1000).toFixed(1)}s ${text}`);
const timings = [];

function check(condition, message) {
  if (!condition) throw new Error(`check failed: ${message}`);
  log(`ok: ${message}`);
}

async function until(condition, message, ms = 30000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await condition()) return;
    await page.waitForTimeout(50);
  }
  throw new Error(`timed out: ${message}`);
}

const play = () => page.getByTestId('play-mode');
const number = async (locator) => Number(/[+−-]?\d+/u.exec((await locator.first().textContent()) ?? '')?.[0].replace('−', '-'));
const hp = () => number(page.locator('[data-testid="vitals"] [data-testid="hit-points"]'));
const keyStat = (key) => number(page.locator(`[data-testid="vitals"] button[data-stat="${key}"]`));
const held = async (locator) => Number(await locator.first().getAttribute('data-held'));
const pips = (label) => play().locator(`[role="group"][aria-label^="${label}:"]`);
const saved = () => page.locator('[data-testid="save-status"][data-status="saved"]').waitFor({ timeout: 30000 });

/** Clicks and waits for `changed` to hold, timing the round trip (engine edit and repaint). */
async function act(label, click, changed) {
  const t = performance.now();
  await click();
  await until(changed, label);
  timings.push([label, Math.round(performance.now() - t)]);
}

try {
  // A fresh browser library.
  await page.goto(`${base}?persist`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: 'Use an in-memory library' }).click();
  await page.getByRole('heading', { name: 'Characters' }).waitFor();

  // Homebrew is managed in the campaign profile editor; the Default profile has no characters yet, so allowing the
  // sample is saved at once.
  await page.getByRole('button', { name: 'Campaign profiles', exact: true }).click();
  await page.getByRole('tab', { name: /^Homebrew packs/u }).click();
  await page.getByRole('button', { name: 'Import sample (Our Campaign Homebrew)' }).click();
  await page.locator('[data-pack="our-campaign"]', { hasText: 'loaded' }).waitFor({ timeout: 30000 });
  await page.getByLabel('Our Campaign Homebrew').click();
  await until(async () => (await page.getByRole('tab', { name: 'Homebrew packs (1)' }).count()) === 1, 'the sample is allowed in Default');
  await page.locator('[data-testid="profile-save-status"][data-status="saved"]').waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: 'Characters', exact: true }).click();
  await page.locator('input[type="file"]').setInputFiles(fixture);
  await page.getByText('Import complete').waitFor({ timeout: 30000 });
  await page.locator('[data-character="Tilly Brightwhistle"]').getByRole('button', { name: 'Play', exact: true }).click();
  await play().waitFor({ timeout: 30000 });
  log('play mode open');

  // Damage: 3 fire against the slime's weakness 1 is 4.
  const max = await hp();
  await page.getByLabel('Amount').fill('3');
  await page.locator('input[aria-label="Damage type"]').fill('fire');
  await page.getByRole('option', { name: 'fire', exact: true }).click();
  await act('damage', () => page.getByRole('button', { name: 'Damage', exact: true }).click(), async () => (await hp()) === max - 4);
  check(/weakness/iu.test((await page.getByTestId('last-damage').textContent()) ?? ''), `3 fire damage takes 4 with the slime's weakness (${max} → ${max - 4})`);

  // Frightened 2: −2 status to AC and saves.
  const ac = await keyStat('ac');
  const will = await keyStat('save:will');
  await page.locator('input[aria-label="Add condition"]').fill('Frightened');
  await page.getByRole('option', { name: 'Frightened', exact: true }).click();
  await page.getByLabel('Condition value').fill('2');
  await act('condition', () => page.getByTestId('conditions').getByRole('button', { name: 'Add', exact: true }).click(), async () => (await keyStat('ac')) === ac - 2);
  check((await keyStat('save:will')) === will - 2, `frightened 2: AC ${ac} → ${ac - 2}, Will ${will} → ${will - 2}`);
  check(/−2 status/u.test((await page.locator('[data-condition="Frightened"]').textContent()) ?? ''), 'the condition says what it does');
  // Its name opens the rules text.
  await page.locator('[data-condition="Frightened"]').getByRole('button', { name: 'Frightened', exact: true }).click();
  const detail = page.getByTestId('entry-detail');
  await detail.locator('.rich-text, p').first().waitFor({ timeout: 30000 });
  check(/afraid|fear|status penalty/iu.test((await detail.textContent()) ?? ''), "the condition's name opens its rules text");
  await page.mouse.move(0, 0);
  await page.waitForTimeout(300);
  await shot('28-entry-detail.png');
  await page.keyboard.press('Escape');
  await detail.waitFor({ state: 'detached' });
  // So does a mode's: Gloam's daily mode opens the slime's own entry.
  await page.getByTestId('modes').getByRole('button', { name: /^Gloam: daily mode: rules text of / }).click();
  await detail.locator('.rich-text, p').first().waitFor({ timeout: 30000 });
  check(/Gloam/u.test((await detail.locator('h4').textContent()) ?? ''), "a mode's name opens the rules text of its item");
  await page.keyboard.press('Escape');
  await detail.waitFor({ state: 'detached' });

  // Cast from a 1st-rank Wizard slot.
  const rank1 = play().locator('[data-entry="wizard"] [data-rank="1"]');
  const slots = await held(rank1.locator('[role="group"]'));
  await act('cast', () => rank1.getByRole('button', { name: /^Cast / }).first().click(), async () => (await held(rank1.locator('[role="group"]'))) === slots - 1);
  check(true, `casting a spell uses a rank-1 slot (${slots} → ${slots - 1})`);

  // A focus spell, and a hero point.
  const focus = await held(pips('Focus points'));
  const focusSpell = play().locator('[data-entry]').filter({ hasText: /·\s*focus/u }).first().getByRole('button', { name: /^Cast / }).first();
  await act('focus', () => focusSpell.click(), async () => (await held(pips('Focus points'))) === focus - 1);
  const hero = await held(pips('Hero points'));
  await act('hero', () => page.getByTestId('points').getByRole('button', { name: 'Spend', exact: true }).click(), async () => (await held(pips('Hero points'))) === hero - 1);
  check(true, `focus ${focus} → ${focus - 1}, hero points ${hero} → ${hero - 1}`);
  await saved();
  await page.mouse.move(0, 0);
  await shot('13-play-mode.png');

  // Rest heals; daily preparations switch the slime to Sticky Skin and bring the slot and focus back.
  const hurt = await hp();
  await act('rest', () => page.getByRole('button', { name: 'Rest', exact: true }).click(), async () => (await hp()) > hurt);
  check(true, `Rest regains Hit Points (${hurt} → ${await hp()})`);
  await page.getByRole('button', { name: 'Daily preparations…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Daily preparations' });
  await dialog.locator('[data-mode]').first().waitFor({ timeout: 30000 });
  await dialog.getByText('Sticky Skin').click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(400);
  await shot('14-daily-preparations.png');
  await act('daily preparations', () => dialog.getByRole('button', { name: 'Prepare' }).click(), async () => (await held(rank1.locator('[role="group"]'))) === slots);
  await dialog.waitFor({ state: 'detached' });
  check((await held(pips('Focus points'))) === focus, 'daily preparations bring the slot and Focus Point back');
  await page.getByRole('tab', { name: /^Log/ }).click();
  check((await page.getByTestId('play-log').textContent())?.includes('Daily preparations'), 'the action log shows daily preparations');
  await page.getByRole('tab', { name: 'Spells' }).click();

  // Undo and redo the preparations.
  await act('undo', () => page.getByRole('button', { name: 'Undo', exact: true }).click(), async () => (await held(rank1.locator('[role="group"]'))) === slots - 1);
  await act('redo', () => page.getByRole('button', { name: 'Redo', exact: true }).click(), async () => (await held(rank1.locator('[role="group"]'))) === slots);
  check(true, 'undo and redo daily preparations');

  // Persistence: the play state is saved with the file; reload the app (a restart) and it is all there. Tilly is
  // marked to open at start-up, so the app opens her by itself, in the view last used (Play).
  const before = { hp: await hp(), hero: await held(pips('Hero points')), ac: await keyStat('ac') };
  await page.getByRole('button', { name: 'More for Tilly Brightwhistle' }).click();
  await page.getByTestId('toggle-start-character').click();
  await page.getByTestId('opens-at-start').waitFor({ timeout: 30000 });
  await saved();
  await page.reload();
  await page.getByTestId('character-name').filter({ hasText: 'Tilly Brightwhistle' }).waitFor({ timeout: 30000 });
  await play().waitFor({ timeout: 30000 });
  await page.getByTestId('hit-points').waitFor();
  const after = { hp: await hp(), hero: await held(pips('Hero points')), ac: await keyStat('ac') };
  check(JSON.stringify(after) === JSON.stringify(before), `after a restart: ${JSON.stringify(after)}`);
  check((await page.locator('[data-condition="Frightened"]').count()) === 1, 'frightened is still there');
  await switchMode(page, 'Sheet');
  await page.getByTestId('modes').locator('input[value="sticky"]').waitFor({ state: 'attached', timeout: 30000 });
  check(await page.getByTestId('modes').locator('input[value="sticky"]').isChecked(), 'the slime is still in Sticky Skin');

  // History: the file as imported (full Hit Points, no conditions) was kept when play was first saved; restore it.
  await page.getByRole('button', { name: '← Characters' }).click();
  await page.getByRole('button', { name: 'Actions for Tilly Brightwhistle', exact: true }).click();
  await page.getByRole('menu').getByRole('menuitem', { name: 'History…' }).click();
  const history = page.getByRole('dialog', { name: 'History of Tilly Brightwhistle' });
  const rows = history.locator('tr[data-version]');
  await rows.first().waitFor({ timeout: 30000 });
  const versions = await rows.count();
  await rows.last().getByRole('button', { name: 'Restore' }).click();
  await history.getByText(/^Restored the version/u).waitFor({ timeout: 30000 });
  await until(async () => (await rows.count()) === Math.min(versions + 1, 10), 'the replaced file is kept as a version');
  await history.getByRole('button', { name: 'Close' }).click();
  // Play opens in the tab used last (Sheet); back to Play's own tab.
  await page.locator('[data-character="Tilly Brightwhistle"]').getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByTestId('play-tabs').locator('[role="tab"][aria-selected="true"]', { hasText: 'Sheet' }).waitFor({ timeout: 30000 });
  await switchMode(page, 'Play');
  await play().waitFor({ timeout: 30000 });
  await until(async () => (await page.locator('[data-condition]').count()) === 0, 'the restored version has no conditions');
  check((await hp()) === max, `restoring the imported version puts Hit Points back to ${max} (${versions} versions kept)`);

  console.log('play edits (click → repainted):', timings.map(([label, ms]) => `${label} ${ms} ms`).join(', '));
  log('done');
  if (errors.length > 0) {
    console.log('page errors:', errors);
    process.exitCode = 1;
  }
} catch (error) {
  await page.screenshot({ path: join(fixtureDir, 'failure.png') }).catch(() => undefined);
  console.log(`failure screenshot: ${join(fixtureDir, 'failure.png')}`);
  console.log('page errors:', errors);
  throw error;
} finally {
  await close();
}
