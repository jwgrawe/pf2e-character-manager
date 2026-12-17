import { describe, expect, test } from 'bun:test';

import { characterStatisticInputs, characterStatistics } from '../character-statistics';
import { buildGolden } from './golden-build';
import { officialRegistry } from './golden-registry';

const registry = await officialRegistry();

/** An elf's Elf Lore at `level` once she takes Elven Lore, which trains it like Additional Lore (Player Core). */
function elfLore(level: number): unknown {
  const build = buildGolden(registry, {
    name: 'Lore',
    level,
    ancestry: 'ancestry:elf',
    picks: [{ value: 'feat:elven-lore' }],
  });
  const context = { registry, slots: build.content, variants: [] };
  const inputs = characterStatisticInputs(registry, build.document, context);

  return [...characterStatistics(build.document, { ...context, inputs })].find(
    ([selector]) => String(selector) === 'skill:lore:elf',
  )?.[1];
}

describe('an ancestry Lore feat', () => {
  test('trains its Lore, expert at 3, master at 7 and legendary at 15, like Additional Lore', () => {
    // Intelligence +1, the elf's own boost. Proficiency is the rank's bonus plus the level.
    expect(elfLore(1)).toMatchObject({ ok: true, total: 2 + 1 + 1 });
    expect(elfLore(3)).toMatchObject({ ok: true, total: 4 + 3 + 1 });
    expect(elfLore(7)).toMatchObject({ ok: true, total: 6 + 7 + 1 });
    expect(elfLore(15)).toMatchObject({ ok: true, total: 8 + 15 + 1 });
  });
});
