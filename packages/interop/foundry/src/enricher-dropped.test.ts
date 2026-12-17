import { describe, expect, test } from 'bun:test';

import { NO_LINKS } from './enricher-context';
import type { Fields } from './translate-choice-reads';
import { enrichedRun } from './translate-enricher';

/** Enrichers as Foundry's pf2e packs write them: what maps, what is dropped on purpose and why, what is reported. */

interface Enriched {
  readonly run: unknown;
  readonly reported: Array<string>;
  readonly dropped: Array<string>;
}

function enriched(text: string): Enriched {
  const reported: Array<string> = [];
  const dropped: Array<string> = [];

  const run = enrichedRun(text, {
    links: NO_LINKS,
    marks: [],
    drop: (problem: string, reason: string): void => {
      dropped.push(`${problem} ${reason}`);
    },
    report: (problem: string): void => {
      reported.push(problem);
    },
  });

  return { run, reported, dropped };
}

function words(text: string): Fields {
  return { type: 'text', text, marks: [] };
}

describe('enrichers dropped on purpose', () => {
  test('check: an option that is neither namespaced nor known is still reported; a DC with a stray @ is too', () => {
    const { reported, dropped } = enriched('@Check[will|dc:20|options:mystery] @Check[will|dc:@mystery.value]');

    expect(reported).toEqual(['@Check[options]', '@Check[dc]']);
    expect(dropped).toEqual([]);
  });

  test('damage: @self formulas drop; a formula that fails for another reason is reported', () => {
    const { reported, dropped } = enriched('@Damage[(@self.level)d6[fire]] @Damage[2d6[bogus]]');

    expect(dropped).toEqual(['@Damage[formula] reads-actor']);
    expect(reported).toEqual(['@Damage[type:bogus]']);
  });

  test('check: inflicts options map, area-effect and traits drop, a kingdom DC reads the sheet', () => {
    const { run, reported, dropped } = enriched(
      '@Check[fortitude|dc:25|options:area-effect,inflicts:sickened,inflicts:slowed|traits:damaging-effect] ' +
        '@Check[disable-a-device|dc:resolve(@kingdom.control.dc)|traits:secret,action:disable-a-device]',
    );

    expect(run).toEqual([
      {
        type: 'check',
        statistic: 'save:fortitude',
        dc: 25,
        options: ['inflicts:sickened', 'inflicts:slowed'],
      },
      words(' '),
      words('Disable A Device'),
    ]);

    expect(dropped).toEqual(['@Check[traits] no-node', '@Check[options:area-effect] presentation']);

    expect(reported).toEqual(['@Check[type:disable-a-device]']);
  });

  test('damage: traits are dropped; a formula that reads the item stays text and is dropped', () => {
    const { run, reported, dropped } = enriched(
      '@Damage[2d6[fire]|traits:damaging-effect] @Damage[(@item.system.bonus+1)d8[fire]]{fire damage}',
    );

    expect(run).toEqual([
      { type: 'damage', instances: [{ formula: '2d6', damageType: 'fire' }] },
      words(' '),
      words('fire damage'),
    ]);

    expect(dropped).toEqual(['@Damage[traits] no-node', '@Damage[formula] reads-actor']);
    expect(reported).toEqual([]);
  });
});
