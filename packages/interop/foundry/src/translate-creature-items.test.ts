import { describe, expect, test } from 'bun:test';

import { ContentEntry } from '@pioneer/rules/rule-elements';
import { ContentKind } from '@pioneer/rules/sdk';
import * as z from 'zod';

import { ANCHORED_WYRM } from './testing/anchored-wyrm-fixture';
import { ARBITER } from './testing/arbiter-fixture';
import { AZARKETI_CRAB_CATCHER } from './testing/azarketi-crab-catcher-fixture';
import { coreRulesEntry, coreRulesId, translate } from './testing/import-fixtures';
import type { DocumentFixture } from './testing/import-fixtures';
import { contentEntry, entryOf } from './testing/kind-fixtures';
import { TOR_LINNORM_ITEMS } from './testing/tor-linnorm-items-fixture';

/** Golden tests on real Monster Core creatures: a spellcaster, a multiattack monster, and a humanoid with gear. */

const Ability = z.object({ name: z.string(), cost: z.string().optional(), trigger: z.unknown().optional() });
const Abilities = z.object({ abilities: z.array(Ability) });

const SPELLS = ['read-omens', 'command', 'mending', 'sanctuary'].map((name) => coreRulesEntry(ContentKind.Spell, name));
const DAGGER = coreRulesEntry(ContentKind.Weapon, 'dagger');

function dataOf(fixture: typeof ARBITER, known = [...SPELLS, DAGGER]): Record<string, unknown> | undefined {
  const data = entryOf(translate([fixture], { known }), fixture.name.toLowerCase().replaceAll(' ', '-'))?.kindData;

  return data?.data;
}

describe('translateCreature: spellcasting', () => {
  test('an innate caster: its entry, DC, attack and spells by rank, uses and id', () => {
    expect(dataOf(ARBITER)?.['spellcasting']).toStrictEqual([
      {
        name: 'Divine Innate Spells',
        tradition: 'divine',
        preparation: 'innate',
        dc: 17,
        attack: 9,
        spells: [
          { spell: coreRulesId('spell:read-omens'), rank: 4 },
          { spell: coreRulesId('spell:command'), rank: 1 },
          { spell: coreRulesId('spell:mending'), rank: 1, uses: 3 },
          { spell: coreRulesId('spell:sanctuary'), rank: 1 },
        ],
      },
    ]);
  });

  test('a spell no loaded pack has is reported with its name, not invented', () => {
    const translation = translate([ARBITER], { known: [] });
    const gaps = translation.kindDataGaps.filter(({ field }) => field === 'spellcasting.spells');

    expect(gaps.map(({ raw }) => raw)).toStrictEqual(['Read Omens', 'Command', 'Mending', 'Sanctuary']);
  });

  test('the abilities beside it: a passive trait with a rule, a two-action activity', () => {
    // SAFETY: the translated creature's kind data holds this list, whose elements have the fields named here.
    const abilities = dataOf(ARBITER)?.['abilities'] as Array<{ name: string; cost?: string; rules: Array<unknown> }>;

    expect(abilities.map(({ name, cost }) => [name, cost])).toStrictEqual([
      ['Locate Aeon', undefined],
      ['+1 Status to All Saves vs. Magic', undefined],
      ['Electrical Burst', 'two'],
    ]);
    expect(abilities[1]?.rules).toHaveLength(1);
  });
});

describe('translateCreature: strikes', () => {
  test('a level 21 dragon’s jaws, claw and tail: bonus, damage with its flat bonus, reach and attack effects', () => {
    // SAFETY: the translated creature's kind data holds this list, whose elements have the fields named here.
    const strikes = dataOf(TOR_LINNORM_ITEMS)?.['strikes'] as Array<{ name: string }>;

    expect(strikes).toMatchObject([
      {
        name: 'Jaws',
        range: 'melee',
        bonus: 40,
        damage: [{ dice: 4, die: 'd12', bonus: 19, damageType: 'piercing' }],
        reach: 30,
      },
      { name: 'Claw', bonus: 40, damage: [{ dice: 4, die: 'd8', bonus: 19, damageType: 'slashing' }], reach: 30 },
      { name: 'Tail', bonus: 40, damage: [{ dice: 4, die: 'd6', bonus: 19, damageType: 'bludgeoning' }], reach: 30 },
    ]);
    expect(strikes.map(({ name }) => name)).toStrictEqual(['Jaws', 'Claw', 'Tail']);
  });

  test('names an attack effect from Foundry’s lang table or the ability it points at', () => {
    const lang = { PF2E: { AttackEffectImprovedGrab: 'Improved Grab' } };
    const translation = translate([TOR_LINNORM_ITEMS], { lang });

    const strikes = entryOf(translation, 'tor-linnorm')?.kindData?.data;

    expect(JSON.stringify(strikes)).toContain('Improved Grab');
  });
});

describe('translateCreature: an NPC with gear', () => {
  test('carried equipment links to its entry, and a Lore is a skill', () => {
    const data = dataOf(AZARKETI_CRAB_CATCHER);

    expect(data?.['items']).toStrictEqual([{ item: coreRulesId('weapon:dagger') }]);
    expect(data?.['skills']).toContainEqual({ skill: 'underwater-lore', modifier: 4 });
  });

  test('gear without an entry is reported, and a reaction keeps its trigger', () => {
    const translation = translate([AZARKETI_CRAB_CATCHER], { known: [DAGGER] });

    const abilities = Abilities.parse(entryOf(translation, 'azarketi-crab-catcher')?.kindData?.data);

    const swim = abilities.abilities.find(({ name }) => name === 'Swim Away');

    expect(translation.kindDataGaps.filter(({ field }) => field === 'items').map(({ raw }) => raw)).toStrictEqual([
      'Crab Cage',
    ]);
    expect(swim).toMatchObject({ cost: 'reaction' });
    expect(swim?.trigger).toBeDefined();
  });
});

interface ItemPatch {
  readonly quantity?: number;
  readonly prepared?: { readonly value: string };
}

/** The fixture with the `system` of its embedded item `name` (of `type`) merged with `patch`. */
function withItem(
  fixture: DocumentFixture,
  { name, type }: { name: string; type: string },
  patch: ItemPatch,
): DocumentFixture {
  const copy = structuredClone(fixture);

  for (const item of copy.items ?? []) {
    if (
      'name' in item &&
      item.name === name &&
      'type' in item &&
      item.type === type &&
      'system' in item &&
      typeof item.system === 'object' &&
      item.system !== null
    ) {
      Object.assign(item.system, patch);
    }
  }

  return copy;
}

describe('translateCreature: items Foundry sets oddly', () => {
  test('gear carried in a quantity of 0 is left out and reported, and the creature imports', () => {
    const spent = withItem(AZARKETI_CRAB_CATCHER, { name: 'Dagger', type: 'weapon' }, { quantity: 0 });
    const translation = translate([spent], { known: [...SPELLS, DAGGER] });
    const entry = entryOf(translation, 'azarketi-crab-catcher');

    expect(dataOf(spent)?.['items']).toBeUndefined();
    expect(ContentEntry.safeParse(contentEntry(entry)).error).toBeUndefined();
    expect(
      translation.kindDataGaps.filter(({ field }) => field === 'items.quantity').map(({ raw }) => raw),
    ).toStrictEqual(['Dagger']);
  });

  test('an entry cast from scrolls ("items") has no preparation to keep: reported, and the creature imports', () => {
    const scrolls = withItem(
      ARBITER,
      { name: 'Divine Innate Spells', type: 'spellcastingEntry' },
      { prepared: { value: 'items' } },
    );

    const translation = translate([scrolls], { known: [...SPELLS, DAGGER] });
    const entry = entryOf(translation, 'arbiter');

    expect(dataOf(scrolls)?.['spellcasting']).toBeUndefined();
    expect(ContentEntry.safeParse(contentEntry(entry)).error).toBeUndefined();
    expect(
      translation.kindDataGaps.filter(({ field }) => field === 'spellcasting.preparation').map(({ raw }) => raw),
    ).toStrictEqual([{ name: 'Divine Innate Spells', preparation: 'items' }]);
  });
});

describe('translateCreature: reactions, effects and death notes', () => {
  const translation = translate([ANCHORED_WYRM]);
  const { abilities } = Abilities.parse(entryOf(translation, 'anchored-wyrm')?.kindData?.data);

  test('a reaction whose first paragraph, set off by a rule from its Effect, is its trigger', () => {
    const anchor = abilities.find(({ name }) => name === 'Soul Anchor');

    expect(anchor).toMatchObject({ cost: 'reaction' });
    expect(anchor?.trigger).toStrictEqual([
      {
        type: 'paragraph',
        content: [{ type: 'text', text: 'A creature within 60 feet would drop to 0 Hit Points' }],
      },
    ]);
  });

  test('a reaction with no trigger text still has none, and is reported', () => {
    expect(abilities.find(({ name }) => name === 'Ferocity')).toStrictEqual({ name: 'Ferocity' });
    expect(
      translation.kindDataGaps.filter(({ field }) => field === 'abilities.trigger').map(({ raw }) => raw),
    ).toStrictEqual(['Ferocity']);
  });

  test('an embedded effect and a death note are left out on purpose, not reported', () => {
    expect(abilities.map(({ name }) => name)).toContain('Death Throes');
    expect(translation.kindDataGaps.map(({ field }) => field)).not.toContain('items.effect');
    expect(translation.kindDataGaps.map(({ field }) => field)).not.toContain('deathNote');
  });
});

interface AbilityPatch {
  readonly description?: { readonly value: string };
  readonly selfEffect?: { readonly uuid: string };
}

/** The wyrm with the fields of its ability `name`'s `system` replaced. */
function withAbility(name: string, patch: AbilityPatch): DocumentFixture {
  const wyrm = structuredClone(ANCHORED_WYRM);

  for (const item of wyrm.items ?? []) {
    if (
      'name' in item &&
      item.name === name &&
      'system' in item &&
      typeof item.system === 'object' &&
      item.system !== null
    ) {
      Object.assign(item.system, patch);
    }
  }

  return wyrm;
}

describe('translateCreature: glossary reactions and self effects', () => {
  const FEROCITY_TRIGGER = 'The monster is reduced to 0 HP.';

  const lang = {
    PF2E: {
      NPC: {
        Abilities: {
          Glossary: {
            Ferocity: `<p><strong>Trigger</strong> ${FEROCITY_TRIGGER}</p><hr /><p><strong>Effect</strong> It stays up.</p>`,
          },
        },
      },
    },
  };

  const glossary = withAbility('Ferocity', {
    description: { value: '<p>@Localize[PF2E.NPC.Abilities.Glossary.Ferocity]</p>' },
  });

  test('a reaction whose trigger is only a glossary line takes the trigger from the lang table', () => {
    const translation = translate([glossary], { lang });
    const { abilities } = Abilities.parse(entryOf(translation, 'anchored-wyrm')?.kindData?.data);

    expect(abilities.find(({ name }) => name === 'Ferocity')?.trigger).toStrictEqual([
      { type: 'paragraph', content: [{ type: 'text', text: FEROCITY_TRIGGER }] },
    ]);
    expect(translation.kindDataGaps.map(({ field }) => field)).not.toContain('abilities.trigger');
  });

  test('a self effect that points at an effect item left out on purpose is not reported', () => {
    const withEffect = withAbility('Soul Anchor', {
      selfEffect: { uuid: 'Compendium.pf2e.bestiary-effects.Item.Effect: Raise a Shield' },
    });

    const translation = translate([withEffect]);

    expect(translation.kindDataGaps.map(({ field }) => field)).not.toContain('selfEffect');
  });
});

describe('translateCreature: validity', () => {
  test.each([ARBITER, AZARKETI_CRAB_CATCHER, TOR_LINNORM_ITEMS])('$name is a valid creature entry', (fixture) => {
    const entry = entryOf(
      translate([fixture], { known: [...SPELLS, DAGGER] }),
      fixture.name.toLowerCase().replaceAll(' ', '-'),
    );

    expect(ContentEntry.safeParse(contentEntry(entry)).error).toBeUndefined();
  });
});
