/**
 * The builder end to end, in the production build with the in-memory library: import the sample homebrew, create a
 * level-1 Gnome Wizard in the creation wizard, level it to 5, take the HB-2 feat and prepare its spell, add and invest
 * the HB-3 slime, switch its mode, and check the sheet's numbers follow. Saves screenshots 09–12.
 *
 *   bun run build && node e2e/builder.mjs
 */
import { launch, switchMode } from './harness.mjs';

const { base, page, errors, shot: take, close } = await launch();

/** A screenshot once nothing is loading and transitions have ended. */
async function shot(name) {
  await page.locator('[data-loading="true"]').first().waitFor({ state: 'detached', timeout: 30000 }).catch(async () => {
    await until(async () => (await page.locator('[data-loading="true"]').count()) === 0, 'the picker settles');
  });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(500);
  await take(name);
}
const log = (text) => console.log(`${((Date.now() - started) / 1000).toFixed(1)}s ${text}`);
const started = Date.now();

function check(condition, message) {
  if (!condition) throw new Error(`check failed: ${message}`);
  log(`ok: ${message}`);
}

/** Double-click to the slot showing the pick, and click on a slot to its options listed, per slot. */
const pickTimes = [];
const optionTimes = [];

/** The picker's options are loaded for `key` and no pick is in flight. */
async function settled(key) {
  await page.locator(`[data-options-for="${key}"][data-loading="false"]`).waitFor({ timeout: 30000 });
}

function summary(times) {
  const sorted = times.map(([, ms]) => ms).toSorted((a, b) => a - b);
  const at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  const worst = times.toSorted((a, b) => b[1] - a[1]).slice(0, 3).map(([key, ms]) => `${key} ${ms} ms`);
  return `${times.length} · median ${at(0.5)} ms · p90 ${at(0.9)} ms · max ${sorted.at(-1)} ms (${worst.join(', ')})`;
}

/** Picks `label` (or, without one, the first available option) for the slot `key`. */
async function pick(key, label) {
  const t = performance.now();
  await page.locator(`.slot-row[data-slot="${key}"]`).click();
  await settled(key);
  optionTimes.push([key, Math.round(performance.now() - t)]);
  const option =
    label === undefined
      ? page.locator('.option-row:not(.unavailable)').first()
      : page.locator(`.option-row:not(.unavailable)[data-option="${label}"]`);
  if ((await option.count()) === 0) throw new Error(`${key}: no available option ${label ?? ''}`);
  const chosen = label ?? (await option.first().getAttribute('data-option'));
  const value = await option.first().getAttribute('data-value');
  const clicked = performance.now();
  await option.first().dblclick();
  await page
    .locator(`.slot-row[data-slot="${key}"][data-selection="${value}"]:not([data-status="open"]):not([data-status="invalid"])`)
    .waitFor({ timeout: 30000 });
  pickTimes.push([key, Math.round(performance.now() - clicked)]);
  return chosen;
}

/** Fills every open slot the picker shows, preferring the labels given (first available otherwise). */
async function fillOpen(prefer = []) {
  for (let round = 0; round < 60; round += 1) {
    const open = page.locator('.slot-row[data-status="open"], .slot-row[data-status="invalid"]');
    if ((await open.count()) === 0) return;
    const key = await open.first().getAttribute('data-slot');
    await page.locator(`.slot-row[data-slot="${key}"]`).click();
    await settled(key);
    let label;
    for (const candidate of prefer) {
      if ((await page.locator(`.option-row:not(.unavailable)[data-option="${candidate}"]`).count()) > 0) {
        label = candidate;
        break;
      }
    }
    log(`  ${key} → ${await pick(key, label)}`);
  }
  throw new Error('fillOpen: too many rounds');
}

/** Waits for an async condition (the UI updates after the engine answers). */
async function until(condition, message, ms = 30000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await condition()) return;
    await page.waitForTimeout(100);
  }
  throw new Error(`timed out: ${message}`);
}

async function statTotal(key) {
  return (await page.locator(`[data-testid="skills"] button[data-stat="${key}"]`).first().textContent())?.trim();
}

/** Skills to train and raise; Deception stays untrained so the slime's Mirror Skin shows on it. */
const SKILLS = ['Arcana', 'Crafting', 'Society', 'Occultism', 'Medicine', 'Nature', 'Religion', 'Thievery', 'Stealth', 'Acrobatics', 'Athletics'];
const ATTRIBUTES = ['Intelligence', 'Dexterity', 'Constitution', 'Wisdom'];

/** Opens a character card's menu and picks an item, once the previous menu has closed. */
async function cardAction(name, item) {
  await page.getByRole('menu').waitFor({ state: 'detached' });
  await page.getByRole('button', { name: `Actions for ${name}`, exact: true }).click();
  await page.getByRole('menu').getByRole('menuitem', { name: item }).click();
}

async function step(label) {
  await page.locator('.mantine-Stepper-step', { hasText: label }).first().click();
}

try {
  await page.goto(base);
  await page.getByRole('button', { name: 'Use an in-memory library' }).click();
  await page.getByRole('heading', { name: 'Characters' }).waitFor();

  // Homebrew lives in the campaign profile editor: import the shipped sample (the campaign's YAML sources), compiled
  // on load, and allow it in the default profile. With no characters on it yet, the change is saved at once.
  await page.getByRole('button', { name: 'Campaign profiles', exact: true }).click();
  await page.getByRole('tab', { name: /^Homebrew packs/u }).click();
  await page.getByRole('button', { name: 'Import sample (Our Campaign Homebrew)' }).click();
  await page.locator('[data-pack="our-campaign"]', { hasText: 'loaded' }).waitFor({ timeout: 30000 });
  log('sample homebrew loaded');
  await page.getByLabel('Our Campaign Homebrew').click();
  await until(async () => (await page.getByRole('tab', { name: 'Homebrew packs (1)' }).count()) === 1, 'the sample is allowed in Default');
  await page.locator('[data-testid="profile-save-status"][data-status="saved"]').waitFor({ timeout: 30000 });
  await shot('12-homebrew.png');
  log('homebrew allowed in the default profile');

  // The creation wizard.
  await page.getByRole('button', { name: 'Characters', exact: true }).click();
  await page.getByRole('button', { name: 'New character' }).click();
  await page.getByTestId('step-ancestry').waitFor({ timeout: 30000 });
  await page.getByTestId('wizard-profile').getByText('Our Campaign Homebrew').waitFor();
  await page.locator('.option-row[data-option="Gnome"]').waitFor();
  await pick('ancestry', 'Gnome');
  await fillOpen();

  await step('Heritage');
  await page.locator('.slot-row[data-slot="heritage"]').waitFor();
  await pick('heritage', 'Chameleon Gnome');
  await fillOpen();

  await step('Background');
  await pick('background', 'Scholar');
  await fillOpen(['Arcana']);

  await step('Class');
  await pick('class', 'Wizard');
  await fillOpen(['School of Battle Magic', 'Spell Blending', 'Staff Nexus']);

  await step('Attributes');
  await fillOpen(ATTRIBUTES);
  await shot('09-wizard-attributes.png');

  await step('Skills');
  await fillOpen(SKILLS);
  await step('Feats');
  await fillOpen(['Spark of the First World']);
  await step('Spells');
  await fillOpen();

  await step('Equipment');
  await page.getByTestId('purse').filter({ hasText: '15 gp' }).waitFor({ timeout: 30000 });
  await page.getByLabel('Search items').fill('staff');
  await page.getByRole('button', { name: 'Buy Staff', exact: true }).click();
  await page.locator('td', { hasText: /^Staff$/ }).first().waitFor({ timeout: 30000 });
  log('bought a Staff from the starting 15 gp');

  await step('Details');
  await page.getByLabel('Name').fill('Fizzwick');
  await page.getByText('Every 1st-level choice is made and legal.').waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await page.getByTestId('character-name').filter({ hasText: 'Fizzwick' }).waitFor({ timeout: 30000 });
  await page.getByTestId('hit-points').waitFor();
  const hp = (await page.getByTestId('hit-points').textContent()) ?? '';
  const [current, max] = hp.match(/\d+/gu) ?? [];
  check(current !== undefined && current === max, `a new character starts at full HP (${current}/${max})`);

  // Level up to 5, filling each level's choices; the HB-2 feat at 5 and its spell prepared.
  // Every change is saved as it is made (ADR 0017): no Save button anywhere.
  await switchMode(page, 'Build');
  for (let level = 2; level <= 5; level += 1) {
    await page.getByTestId('level-up').click();
    await page.getByTestId('character-level').filter({ hasText: `Level ${level} ` }).waitFor({ timeout: 30000 });
    await page.locator(`[data-level="${level}"]`).click();
    if (level === 5) {
      const gnomeFeat = page.locator('.slot-row[data-status="open"]', { hasText: 'Gnome feat' });
      await pick(await gnomeFeat.getAttribute('data-slot'), 'Frostbreath Lineage');
    }
    await fillOpen([...ATTRIBUTES, ...SKILLS]);
    log(`level ${level} filled`);
  }
  await page.locator('[data-level="1"]').click();
  await pick('prepared:wizard:1:0', 'Breathe Frost');
  await shot('10-level-up.png');
  await page.locator('[data-testid="save-status"][data-status="saved"]').waitFor({ timeout: 30000 });
  log('build saved by itself');

  // The sheet: the prepared spell, the slime added, worn and invested, its mode switched.
  await switchMode(page, 'Sheet');
  await page.getByTestId('spells').getByText('Breathe Frost').waitFor({ timeout: 30000 });
  check(true, 'Breathe Frost is prepared in a Wizard slot');
  const deceptionBefore = await statTotal('skill:deception');

  await page.getByRole('button', { name: 'Add item…' }).click();
  await page.getByLabel('Search items').fill('gloam');
  await page.getByRole('button', { name: 'Add Gloam (Pet Slime)' }).click();
  await page.keyboard.press('Escape');
  const slime = page.locator('[data-item="Gloam (Pet Slime)"]');
  await slime.waitFor({ timeout: 30000 });
  await slime.getByLabel('How Gloam (Pet Slime) is carried').click();
  await page.getByRole('option', { name: 'Worn' }).click();
  await slime.getByLabel('Invest Gloam (Pet Slime)').click();
  await page.getByTestId('invested').filter({ hasText: 'Invested 1/10' }).waitFor({ timeout: 30000 });
  await page.getByTestId('modes').getByText('Gloam: daily mode').waitFor({ timeout: 30000 });
  const mirror = await statTotal('skill:deception');
  // Mirror Skin makes the wearer trained in Deception: +2 proficiency plus the level (5).
  check(Number(mirror) === Number(deceptionBefore) + 7, `Mirror Skin makes Deception trained (${deceptionBefore} → ${mirror})`);

  await page.getByTestId('modes').getByText('Sticky Skin').click();
  await page.waitForFunction(
    (expected) => document.querySelector('[data-testid="skills"] button[data-stat="skill:deception"]')?.textContent?.trim() === expected,
    deceptionBefore,
    { timeout: 30000 },
  );
  check(true, `switching to Sticky Skin puts Deception back (${mirror} → ${deceptionBefore})`);
  await page.mouse.move(0, 0);
  await page.getByTestId('inventory').scrollIntoViewIfNeeded();
  await shot('11-inventory-modes.png');

  // Character management: duplicate, rename, delete (with confirmation).
  await page.getByRole('button', { name: '← Characters' }).click();
  await cardAction('Fizzwick', 'Duplicate');
  await page.getByRole('heading', { name: 'Fizzwick (copy)', exact: true }).waitFor({ timeout: 30000 });
  await cardAction('Fizzwick (copy)', 'Rename…');
  await page.getByRole('dialog', { name: 'Rename Fizzwick (copy)' }).getByRole('textbox', { name: 'Name' }).fill('Fizzwick Twin');
  await page.getByRole('button', { name: 'Rename', exact: true }).click();
  await page.getByText('characters/fizzwick-twin.json').waitFor({ timeout: 30000 });
  await cardAction('Fizzwick Twin', 'Delete…');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('heading', { name: 'Fizzwick Twin', exact: true }).waitFor({ state: 'detached', timeout: 30000 });
  await page.getByRole('heading', { name: 'Fizzwick', exact: true }).waitFor();
  check(true, 'duplicate, rename and delete');

  console.log(`picks (double-click → slot shows it): ${summary(pickTimes)}`);
  console.log(`options (click a slot → its options listed): ${summary(optionTimes)}`);
  log('done');
  if (errors.length > 0) {
    console.log('page errors:', errors);
    process.exitCode = 1;
  }
} catch (error) {
  if (process.env.FAILURE_SHOT !== undefined) {
    console.log(await page.evaluate(() => [...document.querySelectorAll('[data-options-for], [data-loading]')].map((node) => `${node.tagName} for=${node.getAttribute('data-options-for')} loading=${node.getAttribute('data-loading')}`)));
  }
  if (process.env.FAILURE_SHOT !== undefined) await page.screenshot({ path: process.env.FAILURE_SHOT }).catch(() => undefined);
  console.log('page errors:', errors);
  throw error;
} finally {
  await close();
}
