/**
 * Driving Build mode's cells and the shared picker (ADR 0018) from the e2e scripts: open a cell's picker, choose an
 * option, fill every open cell in a part of the page, place attribute boosts in the boost table. Each pick and each
 * picker opening is timed (click → cell repainted with the pick; click → options listed).
 */

/** A choice cell or origin card's pick button for the slot `key` (the picker itself also carries `data-slot`). */
export function cell(page, key) {
  return page.locator(`.choice-cell[data-slot="${key}"], .origin-pick[data-slot="${key}"]`).first();
}

export function summary(times) {
  if (times.length === 0) return 'none';
  const sorted = times.map(([, ms]) => ms).toSorted((a, b) => a - b);
  const at = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  const worst = times.toSorted((a, b) => b[1] - a[1]).slice(0, 3).map(([key, ms]) => `${key} ${ms} ms`);
  return `${times.length} · median ${at(0.5)} ms · p90 ${at(0.9)} ms · max ${sorted.at(-1)} ms (${worst.join(', ')})`;
}

export function builder(page, log = () => undefined) {
  const pickTimes = [];
  const openTimes = [];
  const boostTimes = [];
  const picker = page.getByTestId('picker');

  /** The picker shows the options of `key` and nothing is in flight. */
  async function settled(key) {
    await page.locator(`[data-testid="picker"][data-options-for="${key}"][data-loading="false"]`).waitFor({ timeout: 30000 });
  }

  async function openPicker(key) {
    const target = cell(page, key);
    await target.scrollIntoViewIfNeeded();
    const t = performance.now();
    await target.click();
    await settled(key);
    openTimes.push([key, Math.round(performance.now() - t)]);
  }

  async function closePicker() {
    if ((await picker.count()) > 0) {
      await page.keyboard.press('Escape');
      await picker.waitFor({ state: 'detached', timeout: 10000 });
    }
  }

  /** In the open picker on `key`: double-clicks `label` (or the first eligible option) and waits for the cell to show it. */
  async function chooseIn(key, label) {
    const rows = page.locator('.picker-row[data-group="eligible"]');
    const option = label === undefined ? rows.first() : page.locator(`.picker-row[data-group="eligible"][data-option=${JSON.stringify(label)}]`).first();
    if ((await option.count()) === 0) throw new Error(`${key}: no eligible option ${label ?? ''}`);
    const chosen = await option.getAttribute('data-option');
    const value = await option.getAttribute('data-value');
    await option.scrollIntoViewIfNeeded();
    const t = performance.now();
    await option.dblclick();
    await page.locator(`.choice-cell[data-slot="${key}"][data-selection="${value}"], .origin-pick[data-slot="${key}"][data-selection="${value}"]`).first().waitFor({ timeout: 30000 });
    pickTimes.push([key, Math.round(performance.now() - t)]);
    return chosen;
  }

  /** Picks `label` (or the first eligible option) for `key`, and closes the picker. */
  async function pick(key, label) {
    if ((await picker.count()) === 0 || (await picker.getAttribute('data-slot')) !== key) {
      await closePicker();
      await openPicker(key);
    }
    const chosen = await chooseIn(key, label);
    await closePicker();
    return chosen;
  }

  /** The first of `prefer` the open picker offers as eligible. */
  async function preferred(prefer) {
    for (const candidate of prefer) {
      if ((await page.locator(`.picker-row[data-group="eligible"][data-option=${JSON.stringify(candidate)}]`).count()) > 0) return candidate;
    }
    return undefined;
  }

  /**
   * Fills every open (or invalid) cell inside `scope`, preferring the labels given. After a pick the picker moves on to
   * the next open slot like it by itself; that is followed.
   */
  async function fillOpen(scope, prefer = []) {
    for (let round = 0; round < 80; round += 1) {
      let key;
      if ((await picker.count()) > 0) {
        // The picker can close between the count and this read (the last open slot was just filled): look again.
        key = await picker.getAttribute('data-slot', { timeout: 2000 }).catch(() => null);
        if (key === null) continue;
        const state = await cell(page, key).getAttribute('data-state').catch(() => null);
        if (state !== 'open' && state !== 'invalid') {
          await closePicker();
          continue;
        }
        await settled(key);
      } else {
        const show = scope.getByTestId('show-spells');
        while ((await show.count()) > 0) await show.first().click();
        const open = scope.locator('.choice-cell[data-state="open"], .choice-cell[data-state="invalid"], .origin-pick[data-state="open"], .origin-pick[data-state="invalid"]');
        if ((await open.count()) === 0) return;
        key = await open.first().getAttribute('data-slot');
        await openPicker(key);
      }
      const chosen = await chooseIn(key, await preferred(prefer));
      log(`  ${key} → ${chosen}`);
    }
    throw new Error('fillOpen: too many rounds');
  }

  /** Places every open boost of the table inside `scope` (sets at or below the character's level), preferring `attributes`. */
  async function fillBoosts(scope, attributes = []) {
    const order = [...attributes, 'str', 'dex', 'con', 'int', 'wis', 'cha'].filter((each, index, all) => all.indexOf(each) === index);
    for (let round = 0; round < 40; round += 1) {
      const column = scope.locator('.boost-table thead th[data-column]:not(.planned):has(.boost-count.open)').first();
      if ((await column.count()) === 0) return;
      const key = await column.getAttribute('data-column');
      let placed = false;
      await scope.locator('.boost-table-wrap[data-working="false"]').first().waitFor({ timeout: 30000 });
      for (const attribute of order) {
        const box = scope.locator(`[data-boost-cell="${key}:${attribute}"][aria-disabled="false"][aria-pressed="false"]`);
        if ((await box.count()) === 0) continue;
        const t = performance.now();
        await box.click();
        await scope.locator(`[data-boost-cell="${key}:${attribute}"][aria-pressed="true"]`).waitFor({ timeout: 30000 });
        boostTimes.push([`${key}:${attribute}`, Math.round(performance.now() - t)]);
        log(`  boost ${key} → ${attribute}`);
        placed = true;
        break;
      }
      if (!placed) throw new Error(`fillBoosts: nothing to click in ${key}`);
    }
    throw new Error('fillBoosts: too many rounds');
  }

  function report() {
    console.log(`picks (double-click → cell shows the pick): ${summary(pickTimes)}`);
    console.log(`picker (click a cell → options listed): ${summary(openTimes)}`);
    console.log(`boosts (click a cell → table shows it): ${summary(boostTimes)}`);
  }

  return { settled, openPicker, closePicker, chooseIn, pick, fillOpen, fillBoosts, report, pickTimes, openTimes, boostTimes };
}
