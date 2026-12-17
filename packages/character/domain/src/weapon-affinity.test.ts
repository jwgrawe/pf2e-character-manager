import { describe, expect, test } from 'bun:test';

import { ContentRegistry } from '@pioneer/rules/rule-elements';
import { ContentPackBuilder } from '@pioneer/rules/rule-elements/testing';
import { ContentId, ContentKind } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES } from '@pioneer/rules/sdk/testing';

import { FAVOURED, TRAINS_WEAPON, UNTHEMED, WeaponThemeSchema } from './generation-theme';
import { slotContent } from './slot-offer';
import type { SlotContent } from './slot-offer';
import { weaponAffinity } from './weapon-affinity';

/**
 * Feats as the importer gives them (ADR-0008): a `MartialProficiency` whose slug the importer read from the Foundry label,
 * as translated from Battlecry's martial weapons and Rival Academies' polearms and spears.
 */
const pack = new ContentPackBuilder()
  .withId('proficiencies')
  .withFeat('martial-weapons', {
    rules: [
      {
        key: 'MartialProficiency',
        definition: { nodes: ['item:category:martial'], roots: [0] },
        display: { label: 'Martial' },
        sameAs: 'simple',
        slug: 'martial',
      },
    ],
  })
  .withFeat('martial-polearms', {
    rules: [
      {
        key: 'MartialProficiency',
        definition: {
          nodes: ['item:category:martial', 'item:group:polearm', 'item:group:spear', { or: [1, 2] }],
          roots: [0, 3],
        },
        display: { label: 'Martial Polearms and Spears' },
        sameAs: 'simple',
        slug: 'martial-polearms-and-spears',
      },
    ],
  });

const registry = new ContentRegistry();

registry.register(pack.build());

const content: SlotContent = { ...slotContent(registry), namespaces: CORE_NAMESPACES };
const feat = (name: string): ContentId => ContentId.parse(pack.idOf(ContentKind.Feat, name));

describe('weapon affinity of a translated MartialProficiency', () => {
  test('a definition that covers the weapon trains it', () => {
    const sword = WeaponThemeSchema.parse({ category: 'martial', group: 'sword' });

    expect(weaponAffinity(content, feat('martial-weapons'), sword)).toBe(TRAINS_WEAPON);
  });

  test('a definition the weapon does not satisfy leaves it unthemed', () => {
    const simple = WeaponThemeSchema.parse({ category: 'simple', group: 'sword' });

    expect(weaponAffinity(content, feat('martial-weapons'), simple)).toBe(UNTHEMED);
  });

  test('a definition that names the weapon group favours it', () => {
    const spear = WeaponThemeSchema.parse({ category: 'martial', group: 'spear' });

    expect(weaponAffinity(content, feat('martial-polearms'), spear)).toBe(FAVOURED);
  });
});
