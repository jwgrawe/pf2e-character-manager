/**
 * An item alteration of a weapon's damage die to a size that doesn't exist, through the desktop engine: one that names
 * the size (an upgrade to a d7) is refused when the homebrew compiles, naming the file, the entry and the value; one
 * whose size is worked out (a d4 stepped up by 3) keeps the die and is a sheet issue naming its source and the value.
 */
import { beforeAll, describe, expect, test } from 'bun:test';

import { contentId, EntrySlug, PackId } from '@pioneer/rules/sdk';

import { DEFAULT_BOOKS } from './content-index';
import { DesktopEngine } from './desktop-engine';
import type { HomebrewItem } from './homebrew-sources';
import { newProfile } from './profile';
import { catalogFetcher } from './testing/catalog-fetcher';

const TIMEOUT = 120_000;

/** A homebrew pack with one boon: an effect whose alteration changes the fist's damage die by `rule`. */
function fistPack(directory: string, rule: string): HomebrewItem {
  return {
    kind: 'source',
    directory,
    files: [
      { name: 'pack.yaml', text: `id: ${directory}\ntitle: Odd fists\npublisher: Our table\n` },
      {
        name: 'effect.yaml',
        text: [
          '- name: Odd Fist',
          '  level: 1',
          '  description: Your fists hit strangely.',
          '  rules:',
          '    - key: ItemAlteration',
          '      items: { nodes: [item:category:unarmed], roots: [0] }',
          '      property: damage-dice-faces',
          rule,
          '  data:',
          '    category: other',
          '    duration:',
          '      type: unlimited',
          '',
        ].join('\n'),
      },
    ],
  };
}

const STEPPED = fistPack('stepped-fists', '      mode: add\n      value: 3');
const NAMED = fistPack('named-fists', '      mode: upgrade\n      value: 7');
const PROFILE = { ...newProfile('odd', 'Odd fists', DEFAULT_BOOKS), homebrew: ['stepped-fists'] };

const engine = new DesktopEngine(catalogFetcher);

beforeAll(async () => {
  await engine.configure({ profiles: [PROFILE], defaultProfile: 'odd', homebrew: [STEPPED, NAMED] });
}, TIMEOUT);

describe('an item alteration to a die of no size', () => {
  test(
    'named in the source, it is a compile problem with the file, the entry and the value',
    async () => {
      const result = await engine.configure({ profiles: [PROFILE], defaultProfile: 'odd', homebrew: [STEPPED, NAMED] });
      const named = result.homebrew.find((pack) => pack.location.includes('named-fists'));

      expect(result.homebrew.find((pack) => pack.id === 'stepped-fists')?.ok).toBe(true);
      expect(named?.ok).toBe(false);
      expect(named?.problems).toContainEqual(
        expect.objectContaining({
          file: 'homebrew/named-fists/effect.yaml',
          entry: 'Odd Fist',
          path: 'rules.0.value',
          message: 'a damage die of 7 faces is no die size: use 4, 6, 8, 10 or 12 (d4 to d12)',
        }),
      );
    },
    TIMEOUT,
  );

  test(
    'worked out when applied, it keeps the die and is a sheet issue naming its source and the value',
    async () => {
      const { summary } = await engine.createDraft('Brawler');
      const classes = await engine.options(summary.id, 'class');
      await engine.edit(summary.id, { field: 'selectSlot', slot: 'class', selection: classes.find((option) => option.label === 'Fighter')?.value } as never);
      const before = await engine.sheet(summary.id);

      expect(before.view.strikes.find((strike) => strike.key === 'fist')?.damageDice).toBe('1d4');

      const boon = contentId(PackId.parse('stepped-fists'), EntrySlug.parse('effect:odd-fist'));
      await engine.edit(summary.id, { field: 'addBoon', boon } as never);
      const after = await engine.sheet(summary.id);

      expect(after.view.strikes.find((strike) => strike.key === 'fist')?.damageDice).toBe('1d4');
      expect(after.view.issues).toContain('Odd Fist: an item alteration gives Fist a damage die of 7 faces, which is no die size; it keeps its d4');
    },
    TIMEOUT,
  );
});
