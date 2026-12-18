/**
 * Campaign profiles end to end, in the production build with the browser library kept in localStorage (`?persist`),
 * so a reload is a restart: import generated characters (levels 1–20), turn on Proficiency without Level and Free
 * Archetype in the Default profile (the impact check lists each character's numbers before → after, and its time is
 * measured), lock and unlock the profile, try taking a book away and cancel, make a second profile, move a character
 * into it and delete it again with a reassign, then write notes, a custom entry and a labelled manual adjustment and
 * see the adjustment in the AC breakdown; mark the character to open at start-up, reload, and check it opens and that
 * it was all kept. Dark theme at 1280×800, one light check.
 * Saves screenshots 16–21.
 *
 *   bun run build && node e2e/profiles.mjs [count]
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { appDir, launch, switchMode } from './harness.mjs';

const count = Number.parseInt(process.argv[2] ?? '8', 10);
const fixtureDir = mkdtempSync(join(tmpdir(), 'pf2e-profiles-'));
execFileSync('bun', ['e2e/make-profiles-fixture.ts', fixtureDir, String(count)], { cwd: appDir, stdio: 'inherit' });
const fixtures = readdirSync(fixtureDir)
  .filter((name) => name.endsWith('.json'))
  .sort()
  .map((name) => join(fixtureDir, name));

const { base, page, errors, shot, close } = await launch();
await page.setViewportSize({ width: 1280, height: 800 });
const started = Date.now();
const log = (text) => console.log(`${((Date.now() - started) / 1000).toFixed(1)}s ${text}`);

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

const number = async (locator) => Number(/[+−-]?\d+/u.exec((await locator.first().textContent()) ?? '')?.[0].replace('−', '-'));
const ac = () => number(page.locator('[data-testid="vitals"] button[data-stat="ac"]'));
const impactModal = () => page.locator('.mantine-Modal-content', { hasText: 'Checked' });
const card = (name) => page.locator(`.mantine-Card-root[data-character="${name}"]`);

/** Opens a character card's menu and picks an item, once the previous menu has closed. */
async function cardAction(name, item) {
  await page.getByRole('menu').waitFor({ state: 'detached' });
  await page.getByRole('button', { name: `Actions for ${name}`, exact: true }).first().click();
  await page.getByRole('menu').getByRole('menuitem', { name: item }).click();
}

async function openSheet(name) {
  await page.getByRole('button', { name: 'Characters', exact: true }).click();
  await page.getByRole('heading', { name: 'Characters', exact: true }).waitFor({ timeout: 30000 });
  await card(name).getByRole('button', { name: 'Play', exact: true }).click();
  await page.getByTestId('character-name').filter({ hasText: name }).waitFor({ timeout: 30000 });
}

async function sheetView(label) {
  await switchMode(page, label);
}

/** Every change to the campaign profiles has been written. */
async function profilesSaved() {
  await page.locator('[data-testid="profile-save-status"][data-status="saved"]').waitFor({ timeout: 30000 });
  await page.getByTestId('pending-profile-changes').waitFor({ state: 'detached', timeout: 30000 });
}

/** Opens the Default profile's editor. */
async function defaultProfile() {
  await page.getByRole('button', { name: 'Campaign profiles', exact: true }).click();
  await page.locator('[data-profile="default"]').click();
  await page.getByRole('heading', { name: 'Campaign profiles' }).waitFor();
}

try {
  await page.goto(`${base}?persist`);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: 'Use an in-memory library' }).click();
  await page.getByRole('heading', { name: 'Characters' }).waitFor();

  for (const fixture of fixtures) {
    await page.locator('input[type="file"]').setInputFiles(fixture);
    await page.getByText('Import complete').waitFor({ timeout: 30000 });
    await page.locator('.mantine-Alert-root', { hasText: 'Import complete' }).getByRole('button').first().click();
  }
  await until(async () => (await page.locator('[data-character]').count()) === fixtures.length, `${fixtures.length} characters imported`);
  log(`${fixtures.length} characters imported`);

  // Orla (level 9) before the change.
  await openSheet('Orla Penhallow');
  await sheetView('Sheet');
  const acBefore = await ac();

  // The profile editor: books by Remaster and legacy, with descriptions.
  await defaultProfile();
  await page.locator('[data-book="player-core"]').waitFor();
  check((await page.getByTestId('legacy-switch').isChecked()) === false, 'legacy content is off by default');
  await page.mouse.move(0, 0);
  await shot('16-profiles.png');

  // Optional rules: PWoL and Free Archetype on → the impact check for every character in the profile.
  await page.getByRole('tab', { name: /^Optional rules/u }).click();
  await page.locator('[data-rule="proficiency-without-level"]').click();
  await page.locator('[data-rule="free-archetype"]').click();
  const t = Date.now();
  await page.getByTestId('save-profile').click();
  await impactModal().waitFor({ timeout: 60000 });
  const shownAfter = Date.now() - t;
  const summary = (await impactModal().locator('p').first().textContent()) ?? '';
  const engineMs = Number(/in (\d+) ms/u.exec(summary)?.[1]);
  check(summary.includes(`Checked ${fixtures.length} characters`), `the impact check covers all ${fixtures.length} characters: "${summary}"`);
  const orla = impactModal().locator('[data-impact="Orla Penhallow"]').first();
  check((await orla.locator('tr', { hasText: /^Armor Class/u }).count()) === 1, "Orla's AC is in the report");
  check(/Free archetype feat/u.test((await orla.textContent()) ?? ''), 'Free Archetype adds new choices');
  log(`impact check for ${fixtures.length} characters: ${engineMs} ms in the worker, ${shownAfter} ms click → report shown`);
  await shot('17-profile-impact.png');
  await impactModal().getByTestId('impact-confirm').click();
  await impactModal().waitFor({ state: 'detached', timeout: 30000 });
  await profilesSaved();

  await openSheet('Orla Penhallow');
  const acAfter = await ac();
  check(acAfter === acBefore - 9, `Proficiency without Level takes the level off AC (${acBefore} → ${acAfter})`);

  // The character header names the campaign profile; the build timeline shows the free archetype slots.
  check((await page.getByTestId('header-profile').textContent())?.includes('Default') === true, 'the character header names its campaign profile');
  await sheetView('Build');
  await page.getByTestId('level-timeline').waitFor({ timeout: 30000 });
  // New free archetype slots are open required choices: their levels open by themselves, and the notice lists them.
  check((await page.getByRole('button', { name: /^Level 2 Free archetype feat/u }).count()) === 1, 'the timeline shows a free archetype feat at level 2');
  check(/Free archetype feat/u.test((await page.getByTestId('open-choices').textContent()) ?? ''), 'the open-choices line lists the free archetype feats');
  const freeArchetype = page.getByRole('button', { name: /^Level 4 Free archetype feat/u });
  await freeArchetype.waitFor();
  // The slot's options load in the worker; the shot waits for them.
  const faKey = await freeArchetype.getAttribute('data-slot');
  const faStarted = Date.now();
  await freeArchetype.click();
  await page.locator(`[data-testid="picker"][data-options-for="${faKey}"][data-loading="false"]`).waitFor({ timeout: 60000 });
  const faAvailable = Number(/(\d+) eligible/u.exec((await page.getByTestId('picker-counts').textContent()) ?? '')?.[1] ?? 0);
  check(faAvailable > 0, `the level-4 free archetype slot offers ${faAvailable} feats (${Date.now() - faStarted} ms click → options)`);
  await page.keyboard.press('Escape');
  await page.getByTestId('picker').waitFor({ state: 'detached' });
  await page.getByTestId('level-4').scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(400);
  await shot('18-timeline.png');

  // Lock: nothing can be changed until it is unlocked.
  await defaultProfile();
  await page.getByTestId('lock-profile').click();
  await page.getByText('This profile can\u2019t be changed until it is unlocked.', { exact: false }).or(page.getByText("This profile can't be changed")).first().waitFor();
  await page.getByRole('tab', { name: /^Optional rules/u }).click();
  check(await page.locator('[data-rule="free-archetype"]').isDisabled(), 'a locked profile has its switches disabled');
  await page.getByTestId('lock-profile').click();
  await until(async () => !(await page.locator('[data-rule="free-archetype"]').isDisabled()), 'unlocked');
  log('lock and unlock');

  // Taking a book away: the check lists the picks that would need re-selection; cancel.
  await page.getByRole('tab', { name: /^Books/u }).click();
  await page.locator('[data-book="player-core-2"]').click();
  await page.getByTestId('save-profile').click();
  await impactModal().waitFor({ timeout: 60000 });
  check((await impactModal().getByText('Needs re-selection').count()) > 0, 'taking Player Core 2 away breaks picks, and the check says so');
  await impactModal().getByRole('button', { name: 'Cancel' }).click();
  await page.getByTestId('undo-profile-changes').click();
  check(await page.locator('[data-book="player-core-2"]').isChecked(), 'cancel keeps the profile as it was');

  // A second profile; move a character into it.
  await page.getByRole('button', { name: 'New campaign profile' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Thursday group');
  await page.getByRole('dialog').getByRole('button', { name: 'Create', exact: true }).click();
  await page.locator('[data-profile="thursday-group"]').waitFor();
  await page.getByRole('button', { name: 'Characters', exact: true }).click();
  await cardAction('Edric Ashgrove', 'Move to campaign profile…');
  await page.getByRole('button', { name: 'Check…' }).click();
  await impactModal().waitFor({ timeout: 30000 });
  await impactModal().getByTestId('impact-confirm').click();
  await page.locator('[data-profile-group="thursday-group"]').waitFor({ timeout: 30000 });
  check((await card('Edric Ashgrove').getByTestId('character-profile').textContent()) === 'Thursday group', 'Edric moved to the Thursday group');
  await page.mouse.move(0, 0);
  await shot('19-characters-by-profile.png');

  // Deleting a profile with a character: it moves back first.
  await page.getByRole('button', { name: 'Campaign profiles', exact: true }).click();
  await page.locator('[data-profile="thursday-group"]').click();
  await page.getByRole('button', { name: 'More ▾' }).click();
  await page.getByRole('menuitem', { name: 'Delete…' }).click();
  await page.getByRole('button', { name: 'Move and delete' }).click();
  await page.locator('[data-profile="thursday-group"]').waitFor({ state: 'detached', timeout: 30000 });
  await page.getByRole('button', { name: 'Characters', exact: true }).click();
  check((await card('Edric Ashgrove').getByTestId('character-profile').textContent()) === 'Default', 'deleting the profile moved Edric back to Default');

  // Notes: a section, a custom entry and a manual adjustment.
  await openSheet('Alder Venn');
  await sheetView('Sheet');
  const acPlain = await ac();
  // The header's Notes button opens Notes from Build too (as Play's Notes tab).
  await sheetView('Build');
  await page.getByTestId('open-notes').click();
  await page.getByTestId('notes-view').waitFor();
  check((await page.getByTestId('play-tabs').locator('[role="tab"][aria-selected="true"]').textContent()) === 'Notes', "the Notes button opens Play's Notes tab from Build");
  const backstory = page.getByRole('textbox', { name: 'Backstory' });
  await backstory.fill('Raised by the lighthouse keepers of Otari.');
  await page.getByRole('heading', { name: 'Custom entries' }).click();
  await page.locator('[data-note-section="backstory"]', { hasText: 'Saved' }).waitFor({ timeout: 30000 });

  await page.getByRole('button', { name: 'Add entry…' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Lighthouse Signal');
  await page.getByRole('dialog').getByLabel('Text').fill('Once per day, flash a signal visible for a mile.');
  await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
  await page.locator('[data-custom-entry="Lighthouse Signal"]').waitFor({ timeout: 30000 });

  await page.getByTestId('add-adjustment').click();
  await page.getByRole('dialog').getByLabel('Label').fill('GM ruling: river blessing');
  await page.getByTestId('adjustment-target').click();
  await page.getByRole('option', { name: 'Armor Class', exact: true }).click();
  await page.getByTestId('adjustment-value').fill('2');
  await page.getByRole('dialog').getByRole('combobox', { name: 'Type' }).click();
  await page.getByRole('option', { name: 'circumstance', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
  await page.locator('[data-adjustment="GM ruling: river blessing"]').waitFor({ timeout: 30000 });
  await page.mouse.move(0, 0);
  await shot('20-notes.png');

  await sheetView('Sheet');
  await until(async () => (await ac()) === acPlain + 2, `the adjustment raises AC (${acPlain} → ${acPlain + 2})`);
  await page.locator('[data-testid="vitals"] button[data-stat="ac"]').hover();
  const breakdown = page.locator('.mantine-Popover-dropdown:not(.mantine-Select-dropdown)');
  await breakdown.waitFor();
  check(/Manual: GM ruling: river blessing/u.test((await breakdown.textContent()) ?? ''), 'the AC breakdown lists "Manual: GM ruling: river blessing"');
  await page.waitForTimeout(300);
  await shot('21-manual-adjustment.png');
  await page.mouse.move(0, 0);

  // Switched off, it stops counting.
  await sheetView('Notes');
  await page.getByRole('switch', { name: /^Switch off GM ruling/u }).click({ force: true });
  await sheetView('Sheet');
  await until(async () => (await ac()) === acPlain, 'a switched-off adjustment stops counting');
  log('adjustment switched off and on');
  await sheetView('Notes');
  await page.getByRole('switch', { name: /^Switch on GM ruling/u }).click({ force: true });
  await page.getByRole('switch', { name: /^Switch off GM ruling/u }).waitFor({ timeout: 30000 });
  await sheetView('Sheet');
  await until(async () => (await ac()) === acPlain + 2, 'switched on again, it counts again');

  // Alder opens at start-up (header ⋯ menu); a restart opens it in the view last used (Sheet) and keeps the profile,
  // the notes and the adjustment.
  await page.getByRole('button', { name: 'More for Alder Venn' }).click();
  await page.getByTestId('toggle-start-character').click();
  await page.getByTestId('opens-at-start').waitFor({ timeout: 30000 });
  await page.reload();
  await page.getByTestId('character-name').filter({ hasText: 'Alder Venn' }).waitFor({ timeout: 30000 });
  await page.getByTestId('vitals').waitFor({ timeout: 30000 });
  check((await page.getByTestId('character-mode').locator('label[data-active]').textContent()) === 'Play', 'the start-up character opens by itself, in the mode last used');
  check((await page.getByTestId('play-tabs').locator('[role="tab"][aria-selected="true"]').textContent()) === 'Sheet', "and in Play's tab last used (Sheet)");
  await sheetView('Notes');
  check((await page.getByRole('textbox', { name: 'Backstory' }).inputValue()) === 'Raised by the lighthouse keepers of Otari.', 'the backstory is kept after a restart');
  check((await page.locator('[data-custom-entry="Lighthouse Signal"]').count()) === 1, 'the custom entry is kept');
  check((await page.locator('[data-adjustment="GM ruling: river blessing"]').count()) === 1, 'the adjustment is kept');
  check(await page.getByRole('switch', { name: /^Switch off GM ruling/u }).isChecked(), 'and it is still on');
  await defaultProfile();
  await page.getByRole('tab', { name: /^Optional rules/u }).click();
  check(await page.locator('[data-rule="proficiency-without-level"]').isChecked(), 'the profile keeps Proficiency without Level after a restart');

  // The light theme, checked once.
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByTestId('color-scheme').getByText('Light').click();
  await defaultProfile();
  await page.mouse.move(0, 0);
  await shot('16-profiles-light.png');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByTestId('color-scheme').getByText('Dark').click();

  if (errors.length > 0) {
    throw new Error(`page errors:\n${errors.join('\n')}`);
  }
  log('done');
} catch (error) {
  await page.screenshot({ path: join(tmpdir(), 'pf2e-profiles-failure.png') }).catch(() => undefined);
  console.log(`page errors: ${errors.join(' | ') || 'none'}; screenshot of the failure in ${tmpdir()}/pf2e-profiles-failure.png`);
  throw error;
} finally {
  await close();
}
