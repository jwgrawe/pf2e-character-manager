/**
 * The builder end to end, in the production build with the in-memory library: import the sample homebrew, create a
 * level-1 Gnome Wizard on the creation page (origin cards, the boost table, the shared picker), level it to 5 from the
 * timeline's ghost level, take the HB-2 feat and prepare its spell, add and invest the HB-3 slime, switch its mode,
 * and check the sheet's numbers follow. Saves screenshots 09–12.
 *
 *   bun run build && node e2e/builder.mjs
 */
import { builder } from './build.mjs';
import { launch, switchMode } from './harness.mjs';

const { base, page, errors, shot: take, close } = await launch();

/** A screenshot once nothing is loading and transitions have ended. */
async function shot(name) {
  await until(async () => (await page.locator('[data-loading="true"]').count()) === 0, 'the picker settles');
  await page.mouse.move(0, 0);
  // The summary strip's highlight of a changed attribute fades in about a second.
  await page.waitForTimeout(1800);
  await take(name);
}
const log = (text) => console.log(`${((Date.now() - started) / 1000).toFixed(1)}s ${text}`);
const started = Date.now();

function check(condition, message) {
  if (!condition) throw new Error(`check failed: ${message}`);
  log(`ok: ${message}`);
}

const build = builder(page, log);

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
const ATTRIBUTES = ['int', 'dex', 'con', 'wis'];

/** Opens a character card's menu and picks an item, once the previous menu has closed. */
async function cardAction(name, item) {
  await page.getByRole('menu').waitFor({ state: 'detached' });
  await page.getByRole('button', { name: `Actions for ${name}`, exact: true }).click();
  await page.getByRole('menu').getByRole('menuitem', { name: item }).click();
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

  // Character creation, on one page: origin cards, the boost table, then the rest of 1st level.
  await page.getByRole('button', { name: 'Characters', exact: true }).click();
  await page.getByRole('button', { name: 'New character' }).click();
  await page.getByTestId('create-page').waitFor({ timeout: 30000 });
  await page.getByTestId('wizard-profile').getByText('Our Campaign Homebrew').waitFor();
  const checklist = page.getByTestId('creation-checklist');
  check((await checklist.locator('[data-check="ancestry"][data-state="open"]').count()) === 1, 'the checklist starts with the ancestry open');
  const origins = page.getByTestId('step-origins');
  await build.pick('ancestry', 'Gnome');
  await build.pick('heritage', 'Chameleon Gnome');
  await build.pick('background', 'Scholar');
  await build.pick('class', 'Wizard');
  await build.fillOpen(origins, ['Arcana']);
  check((await checklist.locator('[data-check="class"][data-state="done"]').count()) === 1, 'the checklist marks the class done');

  const attributes = page.getByTestId('step-attributes');
  await build.fillBoosts(attributes, ATTRIBUTES);
  check((await attributes.locator('[data-boost-cell="1:class:int"][aria-pressed="true"]').count()) === 1, "the Wizard's key boost is Intelligence");
  check((await page.locator('.strip-attribute.key[data-attribute="int"]').count()) === 1, 'the summary strip marks Intelligence as the key attribute');
  check((await checklist.locator('[data-check="attributes"][data-state="done"]').count()) === 1, 'the checklist marks the attributes done');
  await attributes.scrollIntoViewIfNeeded();
  await shot('09-wizard-attributes.png');

  const firstLevel = page.getByTestId('step-level-1');
  check((await firstLevel.locator('[data-category="features"] .feature .choice-cell').count()) > 0, "the Wizard's class feature choices sit under their features");
  await build.fillOpen(firstLevel, ['School of Battle Magic', 'Spell Blending', 'Staff Nexus', ...SKILLS, 'Spark of the First World']);
  check((await checklist.locator('[data-check="feats"][data-state="done"]').count()) === 1, 'the checklist marks the feats done');

  // A cantrip is prepared once: each cantrip slot holds a different one, and another slot lists the first as not eligible.
  const cantrips = await firstLevel.locator('.choice-cell[data-slot^="prepared:wizard:cantrip:"]').evaluateAll((cells) => cells.map((each) => each.getAttribute('data-selection')));
  check(cantrips.length >= 5 && cantrips.every((each) => each !== null) && new Set(cantrips).size === cantrips.length, `the ${cantrips.length} prepared cantrips are all different`);
  await build.openPicker('prepared:wizard:cantrip:1');
  await page.getByTestId('not-eligible-toggle').click();
  const repeated = page.locator('.picker-row[data-group="not"]', { hasText: 'Already prepared in another cantrip slot' });
  check((await repeated.count()) >= 4, `another cantrip slot lists the ${await repeated.count()} cantrips prepared elsewhere as not eligible, saying why`);
  await build.closePicker();

  const equipment = page.getByTestId('step-equipment');
  await equipment.scrollIntoViewIfNeeded();
  await page.getByTestId('purse').filter({ hasText: '15 gp' }).waitFor({ timeout: 30000 });
  await page.getByLabel('Search items').fill('staff');
  await page.getByRole('button', { name: 'Buy Staff', exact: true }).click();
  await page.locator('td', { hasText: /^Staff$/ }).first().waitFor({ timeout: 30000 });
  log('bought a Staff from the starting 15 gp');

  await page.getByLabel('Name').fill('Fizzwick');
  await page.getByText('Every 1st-level choice is made and legal.').waitFor({ timeout: 30000 });
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await page.getByTestId('character-name').filter({ hasText: 'Fizzwick' }).waitFor({ timeout: 30000 });
  await page.getByTestId('hit-points').waitFor();
  const hp = (await page.getByTestId('hit-points').textContent()) ?? '';
  const [current, max] = hp.match(/\d+/gu) ?? [];
  check(current !== undefined && current === max, `a new character starts at full HP (${current}/${max})`);

  // Level up to 5 from the ghost level at the top of the timeline, filling each level's choices; the HB-2 feat at 5
  // and its spell prepared. Every change is saved as it is made (ADR 0017): no Save button anywhere.
  await switchMode(page, 'Build');
  for (let level = 2; level <= 5; level += 1) {
    await page.getByTestId('level-up').click();
    await page.getByTestId('character-level').filter({ hasText: `Level ${level} ` }).waitFor({ timeout: 30000 });
    const section = page.getByTestId(`level-${level}`);
    await section.locator('.level-body').waitFor({ timeout: 30000 });
    if (level === 5) {
      const gnomeFeat = section.getByRole('button', { name: /^Level 5 Gnome feat, not chosen/u });
      await build.pick(await gnomeFeat.getAttribute('data-slot'), 'Frostbreath Lineage');
    }
    await build.fillBoosts(section, ATTRIBUTES);
    await build.fillOpen(section, SKILLS);
    check((await page.getByTestId('open-choices').getAttribute('data-count')) === '0', `level ${level} filled: no required choice left`);
  }
  await page.getByTestId('level-toggle-1').click();
  const levelOne = page.getByTestId('level-1');
  if ((await levelOne.getByTestId('show-spells').count()) > 0) await levelOne.getByTestId('show-spells').click();
  await build.pick('prepared:wizard:1:0', 'Breathe Frost');
  await page.getByTestId('level-5').scrollIntoViewIfNeeded();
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

  build.report();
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
