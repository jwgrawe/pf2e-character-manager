import { describe, expect, test } from 'bun:test';

import { characterStatisticInputs, characterStatistics } from '../character-statistics';
import { buildGolden } from './golden-build';
import { officialRegistry } from './golden-registry';

const registry = await officialRegistry();

/** The Hit Points of a level 1 orc fighter of `heritage`, Constitution +0 (no boost but her key attribute is picked). */
function orcHitPoints(heritage: string): unknown {
  const build = buildGolden(registry, {
    name: 'Orc',
    level: 1,
    ancestry: 'ancestry:orc',
    picks: [
      { slot: 'heritage', value: heritage },
      { slot: 'class', value: 'class:fighter' },
      // The fighter's key attribute, without which the class gives no inputs.
      { slot: /^boost:1:class/, value: 'str' },
    ],
  });
  const context = { registry, slots: build.content, variants: [] };
  const inputs = characterStatisticInputs(registry, build.document, context);

  return [...characterStatistics(build.document, { ...context, inputs })].find(
    ([selector]) => String(selector) === 'hp:max',
  )?.[1];
}

describe('a heritage that sets the ancestry Hit Points', () => {
  test('gives the difference: a hold-scarred orc has 12 from her ancestry, not 10 (Player Core)', () => {
    expect(orcHitPoints('heritage:badlands-orc')).toMatchObject({ ok: true, total: 10 + 10 });
    expect(orcHitPoints('heritage:hold-scarred-orc')).toMatchObject({ ok: true, total: 12 + 10 });
  });
});
