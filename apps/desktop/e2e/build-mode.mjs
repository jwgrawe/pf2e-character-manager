/**
 * Build mode end to end (ADR 0018), in the production build with the in-memory library: a random level-1 melee
 * character (seed 11: a Lizardfolk Barbarian), levelled from the timeline's ghost level; the open-choices line and
 * the Build button's count in Play; the shared picker's scope tabs, filters and tokens, keyboard choosing, the "Not
 * eligible" group with its reasons and "Pick anyway" with a note (flagged in Build and on the Sheet); planning a level
 * ahead, reaching it, and lowering the level again; class features and Strikes opening their rules text on the Sheet.
 * Prints the picker's open and filter times and the pick times. Saves screenshots 29–34 (dark, 1280×800; one light
 * check of the timeline and the picker).
 *
 *   bun run build && node e2e/build-mode.mjs
 */
import { builder, cell } from './build.mjs';
import { launch, switchMode } from './harness.mjs';

const { base, page, errors, shot: take, close } = await launch();
const started = Date.now();
const log = (text) => console.log(`${((Date.now() - started) / 1000).toFixed(1)}s ${text}`);
const build = builder(page, log);
const filterTimes = [];
const openTimes = [];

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

async function shot(name) {
  await until(async () => (await page.locator('[data-loading="true"]').count()) === 0, 'nothing is loading');
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.waitForTimeout(1800);
  await take(name);
}

const banner = () => page.getByTestId('open-choices');
const openCount = async () => Number(await banner().getAttribute('data-count'));
const level = async () => Number(await page.getByTestId('build-page').getAttribute('data-level'));

/** The picker's last filter time, once the list has repainted after a change. */
async function filtered(change) {
  const before = await page.getByTestId('picker').getAttribute('data-filters');
  await change();
  await until(async () => (await page.getByTestId('picker').getAttribute('data-filters')) !== before, 'the list repaints');
  filterTimes.push(Number(await page.getByTestId('picker').getAttribute('data-filter-ms')));
}

async function openPicker(key) {
  await build.openPicker(key);
  openTimes.push(Number(await page.getByTestId('picker').getAttribute('data-open-ms')));
}

try {
  await page.goto(base);
  await page.getByRole('button', { name: 'Use an in-memory library' }).click();
  await page.getByRole('heading', { name: 'Characters' }).waitFor();
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Random character…' }).click();
  await page.getByLabel('Name').fill('Valeros');
  await page.getByRole('combobox', { name: 'Role' }).click();
  await page.getByRole('option', { name: 'Melee' }).click();
  await page.getByLabel('Seed (optional)').fill('11');
  await page.getByRole('button', { name: 'Create' }).click();
  await page.getByTestId('character-name').filter({ hasText: 'Valeros' }).waitFor({ timeout: 30000 });
  log(`random character: ${await page.getByTestId('character-level').textContent()}`);

  // Build: every level-1 choice is made; the ghost level 2 reaches the next level.
  await switchMode(page, 'Build');
  await page.getByTestId('build-page').waitFor({ timeout: 30000 });
  await until(async () => (await banner().count()) === 1, 'the open-choices line');
  check((await openCount()) === 0, 'a random level-1 character has no required choice left');
  check((await page.locator('[data-testid="level-2"].ghost').count()) === 1, 'level 2 sits on top as a ghost level, not reached');
  check((await page.getByTestId('level-1').locator('.origin-card').count()) >= 4, 'level 1 shows the origin cards');
  check((await page.getByTestId('level-1').locator('.boost-table').count()) === 1, 'level 1 shows the boost table');
  await page.getByTestId('level-up').click();
  await until(async () => (await level()) === 2, 'level 2 reached');
  await until(async () => (await openCount()) > 0, 'level 2 opens choices');
  const open = await openCount();
  check(open === (await page.getByTestId('level-2').locator('.choice-cell[data-state="open"][data-required]').count()), `the open-choices line counts level 2's ${open} open required cells`);
  check((await page.locator('[data-testid="level-1"] .level-body').count()) === 0, 'level 1 folds to one line once it is complete');
  await shot('29-build-timeline.png');

  // Play shows the count on the Build button.
  await switchMode(page, 'Play');
  await page.getByTestId('build-count').waitFor({ timeout: 30000 });
  check(Number(await page.getByTestId('build-count').getAttribute('data-count')) === open, `in Play the Build button counts ${open} choices left`);
  await switchMode(page, 'Build');
  await page.getByTestId('build-page').waitFor();

  // The picker on the level-2 class feat: scopes, filters, tokens, search over rules text.
  const featCell = page.getByTestId('level-2').locator('[data-category="feats"] .choice-cell[data-state="open"]').first();
  const featKey = await featCell.getAttribute('data-slot');
  const featLabel = (await featCell.getAttribute('aria-label')) ?? '';
  log(`feat slot: ${featLabel}`);
  await openPicker(featKey);
  const picker = page.getByTestId('picker');
  check((await picker.getByTestId('picker-detail').innerText()).trim().length > 0, 'the detail pane is never empty');
  if ((await picker.getByTestId('picker-scopes').count()) > 0) {
    const scopes = await picker.getByTestId('picker-scopes').innerText();
    check(/Dedications/u.test(scopes), `the scope tabs offer dedications (${scopes.replaceAll('\n', ' | ')})`);
    await filtered(() => picker.getByTestId('picker-scopes').getByText(/^Dedications/u).click());
    check((await picker.locator('.picker-row').count()) > 0, 'the Dedications tab lists dedications');
    await filtered(() => picker.getByTestId('picker-scopes').getByText(/^All/u).click());
  }
  const before = await picker.locator('.picker-row').count();
  const sources = picker.getByTestId('picker-facets').getByRole('checkbox');
  check((await sources.count()) > 0, 'the filters are always visible');
  await filtered(() => sources.first().check());
  check((await picker.getByTestId('picker-tokens').locator('.mantine-Badge-root').count()) === 1, 'a filter shows as a removable token');
  await filtered(() => picker.getByTestId('picker-tokens').getByRole('button').first().click());
  check((await picker.getByTestId('picker-tokens').count()) === 0, 'removing the token clears the filter');
  check((await picker.locator('.picker-row').count()) === before, 'the list is back as it was');
  await filtered(() => picker.getByLabel('Search options').fill('rage'));
  const searched = await picker.locator('.picker-row').count();
  check(searched > 0 && searched < before, `searching "rage" (names, traits and rules text) narrows ${before} → ${searched}`);
  await filtered(() => picker.getByLabel('Search options').fill(''));

  // Not eligible: collapsed, with the reason on each row; Pick anyway with a note.
  const toggle = picker.getByTestId('not-eligible-toggle');
  check((await toggle.count()) === 1, 'ineligible feats are collapsed under "Not eligible"');
  check((await picker.locator('.picker-row[data-group="not"]').count()) === 0, 'the group starts collapsed');
  await toggle.click();
  const reasons = picker.locator('.picker-row[data-group="not"]');
  check((await reasons.count()) === (await reasons.filter({ has: page.locator('.picker-reason') }).count()), 'each ineligible feat says why');
  const unmet = reasons.filter({ hasText: 'Prerequisites not met' }).first();
  const refused = (await unmet.count()) > 0 ? unmet : reasons.first();
  const refusedName = await refused.getAttribute('data-option');
  await refused.click();
  await picker.getByTestId('pick-anyway').waitFor();
  if ((await picker.getByTestId('prerequisite-checks').count()) > 0) {
    check((await picker.locator('.prereq-list li[data-status="unmet"]').count()) > 0, `the detail lists ${refusedName}'s unmet prerequisite`);
  }
  await shot('30-picker-not-eligible.png');
  await picker.getByTestId('pick-anyway').click();
  await picker.getByTestId('pick-anyway-panel').getByLabel('Override note').fill('GM allowed it for the campaign');
  await picker.getByTestId('confirm-pick-anyway').click();
  await page.locator(`.choice-cell[data-slot="${featKey}"][data-state="override"]`).waitFor({ timeout: 30000 });
  await build.closePicker();
  check((await cell(page, featKey).getByTestId('override-flag').count()) === 1, `${refusedName} is flagged as picked anyway in Build`);
  check((await openCount()) === open - 1, 'a pick made anyway counts as made');
  await cell(page, featKey).hover();
  await page.getByText('GM allowed it for the campaign', { exact: false }).waitFor();
  check(true, 'the override note shows on the cell');
  await shot('31-pick-anyway.png');

  // Keyboard: ↓ then Enter chooses the second eligible option of the next open cell.
  const nextCell = page.getByTestId('level-2').locator('.choice-cell[data-state="open"]').first();
  if ((await nextCell.count()) > 0) {
    const key = await nextCell.getAttribute('data-slot');
    await openPicker(key);
    const second = page.locator('.picker-row[data-group="eligible"]').nth(1);
    const value = await second.getAttribute('data-value');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.locator(`.choice-cell[data-slot="${key}"][data-selection="${value}"]`).waitFor({ timeout: 30000 });
    check(true, 'the keyboard alone picks: ↓, Enter');
    await build.closePicker();
  }
  await build.fillOpen(page.getByTestId('level-2'));
  check((await openCount()) === 0, 'level 2 is complete');

  // Plan ahead: level 3's choices picked now, marked a plan; checked again when reached.
  await page.getByTestId('level-toggle-3').click();
  const planCell = page.getByTestId('level-3').locator('.choice-cell[data-state="plan"]').first();
  const planKey = await planCell.getAttribute('data-slot');
  await openPicker(planKey);
  check(/a plan/u.test(await page.getByTestId('picker').locator('.picker-head h4').innerText()), 'the picker says the pick is a plan');
  await build.chooseIn(planKey);
  await build.closePicker();
  check((await cell(page, planKey).getAttribute('data-state')) === 'planned', 'the pick is marked planned');
  check((await page.locator('[data-rail-level="3"]').getAttribute('data-state')) === 'planned', 'the rail marks level 3 planned');
  await page.getByTestId('plan-ahead').click();
  await page.getByTestId('level-8').waitFor();
  check(true, 'further levels open for planning');
  await page.getByTestId('plan-ahead').click();
  await page.getByTestId('level-3').scrollIntoViewIfNeeded();
  await shot('32-plan-ahead.png');
  await page.getByTestId('level-up').click();
  await until(async () => (await level()) === 3, 'level 3 reached');
  await until(async () => (await cell(page, planKey).getAttribute('data-state')) === 'filled', 'the planned pick counts once level 3 is reached');
  check(true, 'reaching level 3 makes the planned pick active');
  await page.getByTestId('level-menu').click();
  await page.getByTestId('level-down').click();
  await until(async () => (await level()) === 2, 'back to level 2');
  check((await cell(page, planKey).getAttribute('data-state')) === 'planned', 'lowering the level keeps the pick as a plan');
  await page.getByTestId('level-up').click();
  await until(async () => (await level()) === 3, 'level 3 again');
  await build.fillOpen(page.getByTestId('level-3'));

  // Next ▸ in the open-choices line opens the picker on the first open choice.
  await page.getByTestId('level-up').click();
  await until(async () => (await level()) === 4, 'level 4 reached');
  await until(async () => (await openCount()) > 0, 'level 4 opens choices');
  await page.getByTestId('next-choice').click();
  await page.getByTestId('picker').waitFor();
  check(true, '"Next" opens the picker on the first open choice');
  await shot('33-picker.png');
  await build.fillOpen(page.getByTestId('level-4'));

  // The Sheet: feats and class features, each opening its rules text; the override flagged; Strikes link their weapon.
  await switchMode(page, 'Sheet');
  const features = page.getByTestId('features-card');
  await features.locator('[data-feat]').first().waitFor({ timeout: 30000 });
  check((await features.locator(`[data-feat="${refusedName}"][data-override="true"]`).count()) === 1, `the Sheet flags ${refusedName} as picked anyway`);
  const classFeature = features.locator('[data-class-feature]').first();
  check((await classFeature.count()) === 1, `the Sheet lists class features (${await classFeature.getAttribute('data-class-feature')})`);
  await classFeature.locator('.entry-name').click();
  await page.getByRole('dialog').waitFor();
  check((await page.getByRole('dialog').innerText()).length > 40, 'a class feature opens its rules text');
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  const strike = page.getByTestId('strikes').locator('.entry-name').first();
  check((await strike.count()) === 1, 'a Strike names its weapon as a link');
  await strike.click();
  await page.getByRole('dialog').waitFor();
  check(true, `the Strike opens ${await strike.getAttribute('data-entry-name')}'s rules text`);
  await page.keyboard.press('Escape');
  await features.scrollIntoViewIfNeeded();
  await shot('34-sheet-features.png');

  // The light theme, checked once on the timeline and the picker.
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByTestId('color-scheme').getByText('Light').click();
  await page.getByRole('button', { name: 'Characters', exact: true }).click();
  await page.locator('[data-character="Valeros"]').getByRole('button', { name: 'Build', exact: true }).click();
  await page.getByTestId('build-page').waitFor({ timeout: 30000 });
  await page.getByTestId('level-toggle-3').click();
  await shot('29-build-timeline-light.png');
  await openPicker(await page.getByTestId('level-4').locator('[data-category="feats"] .choice-cell').first().getAttribute('data-slot'));
  await shot('33-picker-light.png');
  await build.closePicker();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByTestId('color-scheme').getByText('Dark').click();

  const sorted = (values) => values.toSorted((a, b) => a - b);
  const median = (values) => sorted(values)[Math.floor(values.length / 2)];
  console.log(`picker opened (click → list painted, measured in the page): ${openTimes.length} · median ${median(openTimes)} ms · max ${Math.max(...openTimes)} ms`);
  console.log(`picker filters (change → list painted, measured in the page): ${filterTimes.length} · median ${median(filterTimes)} ms · max ${Math.max(...filterTimes)} ms`);
  build.report();
  log('done');
  if (errors.length > 0) {
    console.log('page errors:', errors);
    process.exitCode = 1;
  }
} catch (error) {
  if (process.env.FAILURE_SHOT !== undefined) await page.screenshot({ path: process.env.FAILURE_SHOT }).catch(() => undefined);
  console.log('page errors:', errors);
  throw error;
} finally {
  await close();
}
