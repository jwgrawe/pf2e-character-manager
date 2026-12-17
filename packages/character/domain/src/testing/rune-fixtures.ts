import type { MagicItemFields } from '@pioneer/rules/sdk/testing';

import { clumsyFixtureId } from './condition-fixture-ids';

/** The effect the Invisibility fixture's activation puts on the wearer. */
export const GO_INVISIBLE_EFFECT = 'ee111111-1111-4111-8111-111111111111';

/** The effect the Winged fixture's activation puts on the wearer. */
export const SKIES_EFFECT = 'ee222222-2222-4222-8222-222222222222';

/** The property runes `ITEM_FIXTURES` holds, by name. */
export const RuneFixture = {
  /** A weapon rune that gives +1 status to Perception, so a test sees its rules work. */
  Flaming: 'flaming',
  Frost: 'frost',
  Shock: 'shock',
  /** A weapon rune for melee weapons only. */
  Keen: 'keen',
  /** An armour rune that gives +1 status to Will. */
  Shadow: 'shadow',
  /** Armour runes made for one damage type, which the crafter chooses when etching them. */
  EnergyResistant: 'energy-resistant',
  EnergyResistantGreater: 'energy-resistant-greater',
  /** A weapon rune made for one creature type, which the crafter chooses when etching it. */
  Bane: 'bane',
  Conducting: 'conducting',
  /** A melee weapon rune whose weapon can be set free to fight on its own (the slug is the real rune's). */
  Animated: 'animated',
  /** A weapon rune with an extradimensional space for poisons and oils (the slug is the real rune's). */
  Coating: 'coating',
  /** A melee weapon rune that holds a spell cast into the weapon (the slug is the real rune's). */
  SpellReservoir: 'spell-reservoir',
  /** A weapon rune that hurts a wielder who is not its owner (the slug is the real rune's). */
  Authorized: 'authorized',
  EnergyVulnerability: 'energy-vulnerability',
  EnergyVulnerabilityGreater: 'energy-vulnerability-greater',
  /** Alignment weapon runes, each refused on a weapon with the other. */
  Holy: 'holy',
  Unholy: 'unholy',
  /** A weapon rune that grants the clumsy condition (as quickstrike grants quickened) while the weapon is wielded. */
  Quickstrike: 'quickstrike',
  /** An armour rune that adds 2 Hit Points to the first healing from a spell or effect (the slug is the real rune's). */
  Moonweave: 'moonweave',
  /** An armour rune that offers a new save against a hostile spell at the start of each turn (the slug is the real rune's). */
  Spellwatch: 'spellwatch',
  /** Armour runes that shorten donning (the slugs are the real ready runes'). */
  Ready: 'ready',
  ReadyGreater: 'ready-greater',
  /** An armour rune with a daily activation (the slug is the real invisibility rune's). */
  Invisibility: 'invisibility',
  /** An armour rune with an hourly activation (the slug is the real winged rune's). */
  Winged: 'winged',
  /** A weapon rune that lets the weapon take the shape of another (the slug is the real shifting rune's). */
  Shifting: 'shifting',
  /** A weapon rune for bludgeoning weapons only, which a weapon shifted into another damage type can't keep. */
  Crushing: 'crushing',
} as const;

export type RuneFixture = (typeof RuneFixture)[keyof typeof RuneFixture];

const PERCEPTION_PLUS_ONE = { key: 'FlatModifier', selectors: ['perception'], type: 'status', value: 1 };

/** A property rune etched onto weapons, optionally only those meeting `restriction`. */
function weaponRune(restriction?: string): MagicItemFields {
  return {
    data: {
      bulk: 'negligible',
      type: 'property',
      etchedOnto: restriction === undefined ? { item: 'weapon' } : { item: 'weapon', restriction },
    },
  };
}

/** A property rune etched onto armour, with no rules of its own. */
function armorRune(): MagicItemFields {
  return { data: { bulk: 'negligible', type: 'property', etchedOnto: { item: 'armor' } } };
}

export const RUNES: Readonly<Record<RuneFixture, MagicItemFields>> = {
  [RuneFixture.Flaming]: { ...weaponRune(), rules: [PERCEPTION_PLUS_ONE] },
  [RuneFixture.Frost]: weaponRune(),
  [RuneFixture.Shock]: weaponRune(),
  [RuneFixture.Keen]: weaponRune('melee'),
  [RuneFixture.Bane]: weaponRune(),
  [RuneFixture.Conducting]: weaponRune(),
  [RuneFixture.Coating]: {
    data: { ...weaponRune().data, activations: [{ slug: 'coating', name: 'Coating', cost: 'one' }] },
  },
  [RuneFixture.Animated]: {
    data: {
      ...weaponRune('melee').data,
      activations: [{ slug: 'set-free', name: 'Set Free', cost: 'two', unapplied: true }],
    },
  },
  [RuneFixture.SpellReservoir]: {
    data: {
      ...weaponRune('melee').data,
      activations: [
        { slug: 'channeled-release', name: 'Channeled Release', cost: 'two' },
        { slug: 'safe-release', name: 'Safe Release', cost: 'one' },
      ],
    },
  },
  [RuneFixture.Authorized]: weaponRune(),
  [RuneFixture.EnergyVulnerability]: weaponRune(),
  [RuneFixture.EnergyVulnerabilityGreater]: weaponRune(),
  [RuneFixture.Holy]: {
    data: {
      ...weaponRune('without-unholy-rune').data,
      activations: [{ slug: 'holy-healing', name: 'Holy Healing', frequency: { max: 1, per: 'day' }, unapplied: true }],
    },
  },
  [RuneFixture.Unholy]: weaponRune('without-holy-rune'),
  [RuneFixture.Quickstrike]: { ...weaponRune(), rules: [{ key: 'GrantItem', item: clumsyFixtureId() }] },
  [RuneFixture.Shifting]: weaponRune(),
  [RuneFixture.Crushing]: weaponRune('bludgeoning'),
  [RuneFixture.Moonweave]: { ...armorRune(), rules: [{ key: 'HealingBonus', value: 2 }] },
  [RuneFixture.Spellwatch]: { ...armorRune(), rules: [{ key: 'TurnStartSave', against: 'hostile-spell' }] },
  [RuneFixture.Invisibility]: {
    data: {
      ...armorRune().data,
      activations: [
        { slug: 'go-invisible', name: 'Go Invisible', frequency: { max: 1, per: 'day' }, effect: GO_INVISIBLE_EFFECT },
      ],
    },
  },
  [RuneFixture.Winged]: {
    data: {
      ...armorRune().data,
      activations: [
        {
          slug: 'take-to-the-skies',
          name: 'Take to the Skies',
          frequency: { max: 1, per: 'hour' },
          effect: SKIES_EFFECT,
        },
      ],
    },
  },
  [RuneFixture.Ready]: armorRune(),
  [RuneFixture.ReadyGreater]: armorRune(),
  [RuneFixture.EnergyResistant]: armorRune(),
  [RuneFixture.EnergyResistantGreater]: armorRune(),
  [RuneFixture.Shadow]: {
    data: { bulk: 'negligible', type: 'property', etchedOnto: { item: 'armor' } },
    rules: [{ key: 'FlatModifier', selectors: ['will'], type: 'status', value: 1 }],
  },
};
