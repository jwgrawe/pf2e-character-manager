import { describe, expect, test } from 'bun:test';

import { foldName } from '@pioneer/shared/utils';

import { classifyRemasterCandidate } from './remaster-audit';

const PACK_NAMES: ReadonlySet<string> = new Set(
  [
    'Eagle-Eye Elixir',
    'Alacritous Horseshoes',
    'Eagle Eye Lens',
    'Birchstaff',
    'Warding Tattoo (Fiend)',
    "Dr. Ushernacht's Astonishing Ink (Minor)",
    "Magical Medal (Gorilla's Might)",
    'Potion of Acid Retaliation (Greater)',
    'Awakened Silver Shot',
    'Backpack Catapult',
    'Feather of Unfounded Bravado',
  ].map((name) => foldName(name)),
);

const PACK_TEXT = ` ${foldName('Advanced Maneuver: Shred. Support Benefit: menacing growls. Activate Stitch Wounds to bind a cut. Boar Charge.')} `;

function classify(type: string, name: string): string {
  return classifyRemasterCandidate({ type, name }, PACK_NAMES, PACK_TEXT);
}

describe('classifyRemasterCandidate', () => {
  test('an action row named only by its traits or time is an activation', () => {
    expect(classify('Action', '(concentrate)')).toBe('activation');
    expect(classify('Action', '(concenctrate, manipulate)')).toBe('activation');
    expect(classify('Action', '(aura, concentrate, fire)')).toBe('activation');
    expect(classify('Action', 'manipulate')).toBe('activation');
    expect(classify('Action', '1 minute (concentrate, manipulate)')).toBe('activation');
    expect(classify('Action', '10 minutes ({{traits 32 "concentrate"}}, {{traits 104 "manipulate"}})')).toBe(
      'activation',
    );
    expect(classify('Action', '{{oneAction}} or {{twoActions}} (concentrate, teleportation)')).toBe('activation');
  });

  test('a named action row is not an activation', () => {
    expect(classify('Action', 'Mystery Lens (concentrate)')).toBe('review');
  });

  test('prose left in an action name is a non-entry', () => {
    expect(
      classify('Action', 'Cast a Spell; This activation takes {{twoActions}} if the spell takes {{oneAction}}'),
    ).toBe('non-entry');
    expect(classify('Action', 'The actions required to Activate the tattoo are the same')).toBe('non-entry');
  });

  test.each([
    ['Vehicles', 'Chariot'],
    ['Siege Weapons', 'Catapult'],
    ['Diseases', 'Filth Fever'],
    ['Item Curses', 'Cursed Dagger'],
    ['Follower', 'Squire'],
    ['Planes', 'Elysium'],
    ['Creature Adjustment', 'Elite'],
  ])('%s has no kind yet, so a row is a missing kind', (type, name) => {
    expect(classify(type, name)).toBe('missing-kind');
  });

  test.each([
    ['Traits', 'Aquadynamic'],
    ['Languages', 'Draconic'],
    ['Rules', 'Flat Checks'],
    ['Bloodlines', 'Draconic'],
    ['Creature Family', 'Dragon'],
    ['Monsters', 'Goblin Warrior'],
  ])('%s lives under another kind, so a row is modelled', (type, name) => {
    expect(classify(type, name)).toBe('modelled');
  });

  test('build guidance is out of scope', () => {
    expect(classify('Class Sample Builds', 'Fighter Sample')).toBe('out-of-scope');
  });

  test('page furniture, price-table and baseline rows are non-entries', () => {
    expect(classify('Sidebar', 'Flat Checks')).toBe('non-entry');
    expect(classify('Source', 'Player Core')).toBe('non-entry');
    expect(classify('Equipment', 'Lodging (Bed, for 1)')).toBe('non-entry');
    expect(classify('Equipment', 'Barding (Heavy; Large)')).toBe('non-entry');
    expect(classify('Weapons', 'Firearm Ammunition (5 rounds)')).toBe('non-entry');
    expect(classify('Armor', 'Unarmored')).toBe('non-entry');
    expect(classify('Weapons', 'Fist')).toBe('non-entry');
  });

  test('archetypes and deities are tracked by the item that writes them by hand', () => {
    expect(classify('Archetypes', 'Spellshot')).toBe('tracked');
    expect(classify('Deities', 'Atheism')).toBe('tracked');
  });

  test('material grades, tiers, runes and generic magic items are variants', () => {
    expect(classify('Equipment', 'Silver Armor (Low-Grade)')).toBe('variant');
    expect(classify('Equipment', 'Cold Iron')).toBe('variant');
    expect(classify('Equipment', 'Dragonhide Shield (High-Grade)')).toBe('variant');
    expect(classify('Equipment', 'Sloughstone Ingot')).toBe('variant');
    expect(classify('Equipment', 'Eagle-Eye Elixir (Greater)')).toBe('variant');
    expect(classify('Equipment', 'Major Birchstaff')).toBe('variant');
    expect(classify('Equipment', 'Magic Weapon (+2 Greater Striking)')).toBe('variant');
    expect(classify('Equipment', '3rd-rank Scroll')).toBe('variant');
  });

  test('a pack entry spelled in another word order or with another article is a variant', () => {
    expect(classify('Equipment', 'Fiend Warding Tattoo')).toBe('variant');
    expect(classify('Equipment', 'Minor Astonishing Ink')).toBe('variant');
    expect(classify('Equipment', 'Medal of Gorilla’s Might')).toBe('variant');
    expect(classify('Equipment', 'Potion of Retaliation')).toBe('variant');
    expect(classify('Equipment', 'Feather of the Unfounded Bravado')).toBe('variant');
    expect(classify('Weapons', 'Backpack Catapult Stones')).toBe('variant');
  });

  test('a group row and a row whose parenthetical is a pack entry are variants', () => {
    expect(classify('Equipment', 'Awakened Metal Shot')).toBe('variant');
    expect(classify('Equipment', 'Awakened Metal Shot (Awakened Silver Shot)')).toBe('variant');
  });

  test('a tier of an item the packs lack is not a variant', () => {
    expect(classify('Equipment', 'Greater Mystery Orb')).toBe('review');
  });

  test('a row sharing only some words with a pack name is not a variant', () => {
    expect(classify('Equipment', 'Backpack Catapult Stones Deluxe')).toBe('review');
    expect(classify('Equipment', 'Mystery Medal')).toBe('review');
    expect(classify('Equipment', 'Catapult')).toBe('review');
  });

  test('an action an entry holds is embedded', () => {
    expect(classify('Action', 'Shred')).toBe('embedded');
    expect(classify('Action', 'Support')).toBe('embedded');
    expect(classify('Action', 'Stitch Wounds (manipulate)')).toBe('embedded');
    expect(classify('Action', 'Boar Charge')).toBe('embedded');
  });

  test('an action no entry holds is left for review', () => {
    expect(classify('Action', 'Circling Flyby')).toBe('review');
  });

  test('a name one edit from a pack name, or one AoN misprints, is a typo', () => {
    expect(classify('Equipment', 'Alacritous Horsehoes')).toBe('typo');
    expect(classify('Rituals', 'Shround of Provinces')).toBe('typo');
  });

  test('anything else is left for review', () => {
    expect(classify('Feats', 'Totally New Feat')).toBe('review');
  });
});
