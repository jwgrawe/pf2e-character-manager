/**
 * Spellcasting, abilities and storage end to end, in the production build: import the sample homebrew and a level-5
 * Gnome Wizard with the HB-2 feat and a Witch Dedication; on the sheet, see one block per source (class, archetype,
 * focus) with spell attack and DC, open Breathe Frost's details (HB-2) with the wizard's breakdowns, keep a spellbook and
 * learn a spell into it; in play, cast a prepared spell (the slot is struck through) and take it back, and see the
 * actions tab with Drain Bonded Item's daily use and the familiar; back on the sheet, add a storage location and move
 * part of a stack there. Click-to-repaint times are measured for casting and moving.
 * Saves screenshots 22–27 (dark, 1280×800; one light check).
 *
 *   bun run build && node e2e/spells.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { appDir, launch, switchMode } from './harness.mjs';

const fixtureDir = mkdtempSync(join(tmpdir(), 'pf2e-spells-'));
const fixture = join(fixtureDir, 'wren.json');
execFileSync('bun', ['e2e/make-spells-fixture.ts', fixture], { cwd: appDir, stdio: 'inherit' });

const { base, page, errors, shot, close } = await launch();
await page.setViewportSize({ width: 1280, height: 800 });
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
    await page.waitForTimeout(10);
  }
  throw new Error(`timed out: ${message}`);
}

/** Clicks and waits for `changed` to hold, timing the round trip (engine edit and repaint). */
async function act(label, click, changed) {
  const t = performance.now();
  await click();
  await until(changed, label);
  timings.push([label, Math.round(performance.now() - t)]);
}

const spells = () => page.getByTestId('spells');
const play = () => page.getByTestId('play-mode');
const held = async (locator) => Number(await locator.first().getAttribute('data-held'));

try {
  await page.goto(base);
  await page.getByRole('button', { name: 'Use an in-memory library' }).click();
  await page.getByRole('heading', { name: 'Characters' }).waitFor();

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
  await page.locator('[data-character="Wren Quillfeather"]').getByRole('button', { name: 'Play', exact: true }).click();
  await switchMode(page, 'Sheet');
  await spells().waitFor({ timeout: 30000 });
  log('sheet open');

  // One block per source, each with its own attack and DC.
  check((await spells().locator('[data-entry="wizard"][data-source="class"]').count()) === 1, 'the wizard block is the class source');
  check((await spells().locator('[data-source="archetype"]').count()) >= 1, 'the Witch Dedication gives an archetype block');
  check((await spells().locator('[data-source="archetype"] [data-spell]').count()) >= 2, 'and it lists its prepared cantrip and 1st-rank spell (S5)');
  check((await spells().locator('[data-entry="witch-focus"]').count()) === 0, 'the patron’s hex stays the witch class’s');
  check((await spells().locator('[data-source="focus"]').count()) >= 1, 'the focus pool has its block');
  const wizard = spells().locator('[data-entry="wizard"]');
  check((await wizard.locator('button[data-stat="spell-attack:wizard"]').count()) === 1, 'the wizard block shows its spell attack');
  check((await wizard.locator('button[data-stat="spell-dc:wizard"]').count()) === 1, 'and its spell DC');
  // The card's top (the archetype's block first) just below the app header.
  await spells().evaluate((element) => {
    element.scrollIntoView({ block: 'start' });
    window.scrollBy(0, -64);
  });
  await page.mouse.move(0, 0);
  await shot('22-spellcasting-sheet.png');

  // HB-2's Breathe Frost: its details, with the wizard's attack and DC breakdowns.
  await wizard.locator('[data-spell="Breathe Frost"]').first().getByRole('button').first().click();
  const detail = page.getByRole('dialog').filter({ has: page.locator('[data-fact]') });
  await detail.locator('[data-fact="Cast"]').waitFor({ timeout: 30000 });
  const facts = (await detail.textContent()) ?? '';
  check(/Area\s*20-foot cone/u.test(facts) && /basic Reflex/u.test(facts), `Breathe Frost's details: area and save (${/Area[^A-Z]*/u.exec(facts)?.[0] ?? ''})`);
  check((await detail.locator('button[data-stat="spell-dc:wizard"]').count()) === 1, 'the details carry the wizard spell DC with its breakdown');
  await page.mouse.move(0, 0);
  await shot('23-spell-detail.png');
  await page.keyboard.press('Escape');
  await detail.waitFor({ state: 'detached' });

  // A spellbook: keep one (it starts with the prepared spells) and learn Grease.
  await wizard.getByRole('button', { name: 'Wizard spellbook' }).click();
  const book = page.getByRole('dialog', { name: 'Wizard spellbook' });
  await book.getByTestId('keep-spellbook').waitFor({ timeout: 30000 });
  await book.getByTestId('keep-spellbook').click({ force: true });
  await book.getByText(/^In the book/u).waitFor({ timeout: 30000 });
  await book.getByLabel('Search spells to learn').fill('grease');
  await book.locator('[data-learn-spell="Grease"]').waitFor({ timeout: 30000 });
  await book.getByRole('button', { name: 'Learn Grease' }).click();
  await book.locator('[data-book-spell="Grease"]').waitFor({ timeout: 30000 });
  check(true, 'a spellbook is kept and Grease is learned into it');
  await book.getByLabel('Search spells to learn').fill('');
  await page.mouse.move(0, 0);
  await page.waitForTimeout(300);
  await shot('24-spellbook.png');
  await page.keyboard.press('Escape');
  await book.waitFor({ state: 'detached' });
  await wizard.getByRole('button', { name: /^Wizard spellbook/u }).filter({ hasText: /Spellbook \(\d+\)/u }).waitFor({ timeout: 30000 });

  // Play: cast a prepared spell from its slot; the slot is struck through and the rank's slots go down; take it back.
  await switchMode(page, 'Play');
  await play().waitFor({ timeout: 30000 });
  await page.getByRole('tab', { name: 'Spells' }).click();
  const rank1 = play().locator('[data-entry="wizard"] [data-rank="1"]');
  const slots = await held(rank1.locator('[role="group"]'));
  const row = rank1.locator('[data-spell]').filter({ has: page.getByRole('button', { name: /^Cast / }) }).first();
  const name = await row.getAttribute('data-spell');
  await act('cast prepared', () => row.getByRole('button', { name: /^Cast / }).click(), async () => (await rank1.locator(`[data-spell="${name}"][data-expended="true"]`).count()) === 1);
  check((await held(rank1.locator('[role="group"]'))) === slots - 1, `casting ${name} expends its slot (${slots} → ${slots - 1})`);
  await page.mouse.move(0, 0);
  await shot('25-play-spells.png');
  await act('take back cast', () => rank1.getByRole('button', { name: `Take back the cast of ${name}` }).click(), async () => (await rank1.locator('[data-expended="true"]').count()) === 0);
  check((await held(rank1.locator('[role="group"]'))) === slots, 'taking it back gives the slot back');

  // A staff: prepared at daily preparations (3 charges, the wizard's highest rank), then a spell cast from it.
  await page.getByRole('button', { name: 'Daily preparations…' }).click();
  const daily = page.getByRole('dialog', { name: 'Daily preparations' });
  await daily.getByTestId('prepare-staff').waitFor({ timeout: 30000 });
  check((await daily.getByLabel(/^Staff to prepare/u).inputValue()) === 'Staff of Fire', 'daily preparations offer the held staff, chosen');
  await daily.getByRole('button', { name: 'Prepare' }).click();
  await daily.waitFor({ state: 'detached' });
  const staffBlock = play().locator('[data-source="staff"]');
  await until(async () => (await staffBlock.locator('[data-charges]').getAttribute('data-charges')) === '3', 'the staff has 3 charges');
  const staffSpell = staffBlock.locator('[data-rank="1"] [data-spell]').first();
  const staffSpellName = await staffSpell.getAttribute('data-spell');
  await act('cast from staff', () => staffSpell.getByRole('button', { name: `Cast ${staffSpellName}` }).click(), async () => (await staffBlock.locator('[data-charges]').getAttribute('data-charges')) === '2');
  check(true, `casting ${staffSpellName} from the staff spends 1 charge (3 → 2)`);

  // Actions: the class's Drain Bonded Item with its daily use, and the familiar.
  await page.getByRole('tab', { name: 'Actions' }).click();
  const drain = page.locator('[data-ability="Drain Bonded Item"]');
  await drain.waitFor({ timeout: 30000 });
  check((await held(drain.locator('[role="group"]'))) === 1, 'Drain Bonded Item has its one daily use');
  await act('use ability', () => drain.getByRole('button', { name: 'Use', exact: true }).click(), async () => (await held(drain.locator('[role="group"]'))) === 0);
  check((await page.locator('[data-companion="Pip"]').count()) === 1, 'the familiar is listed by name');
  await page.mouse.move(0, 0);
  await shot('26-play-actions.png');

  // Storage: a new location, and part of a stack of torches moved there.
  await switchMode(page, 'Sheet');
  const inventory = page.getByTestId('inventory');
  await inventory.waitFor({ timeout: 30000 });
  await inventory.getByTestId('add-location').click();
  await page.getByTestId('location-name').fill('House in Absalom');
  await page.getByTestId('location-save').click();
  await inventory.locator('[data-location="House in Absalom"]').waitFor({ timeout: 30000 });
  await inventory.getByTestId('inventory-place').getByText(/^On person/u).click();
  const torches = inventory.locator('[data-item="Torch"]');
  await torches.getByRole('button', { name: 'Move Torch', exact: true }).click();
  await page.getByTestId('move-quantity').fill('4');
  await act('move to storage', () => page.getByTestId('move-confirm').click(), async () => (await inventory.getByTestId('inventory-place').getByText('House in Absalom (1)').count()) === 1);
  check(/^6 × Torch/u.test(((await torches.first().textContent()) ?? '').trim()), 'six torches stay on the character');
  await inventory.getByTestId('inventory-place').getByText(/^House in Absalom/u).click();
  await inventory.locator('[data-location="House in Absalom"] [data-item="Torch"]').waitFor({ timeout: 30000 });
  check(/^4 × Torch/u.test(((await inventory.locator('[data-location="House in Absalom"] [data-item="Torch"]').textContent()) ?? '').trim()), 'four torches are in the house');
  await inventory.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await shot('27-storage.png');

  // The light theme, checked once on the spells card.
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByTestId('color-scheme').getByText('Light').click();
  await page.getByRole('button', { name: 'Characters', exact: true }).click();
  await page.locator('[data-character="Wren Quillfeather"]').getByRole('button', { name: 'Play', exact: true }).click();
  await switchMode(page, 'Sheet');
  await spells().waitFor({ timeout: 30000 });
  await spells().scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await shot('22-spellcasting-sheet-light.png');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByTestId('color-scheme').getByText('Dark').click();

  console.log('edits (click → repainted):', timings.map(([label, ms]) => `${label} ${ms} ms`).join(', '));
  if (errors.length > 0) {
    throw new Error(`page errors:\n${errors.join('\n')}`);
  }
  log('done');
} catch (error) {
  await page.screenshot({ path: join(tmpdir(), 'pf2e-spells-failure.png') }).catch(() => undefined);
  console.log(`page errors: ${errors.join(' | ') || 'none'}; screenshot of the failure in ${tmpdir()}/pf2e-spells-failure.png`);
  await close();
  throw error;
}

await close();
