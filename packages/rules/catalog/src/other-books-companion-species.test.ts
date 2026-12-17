import { describe, expect, test } from 'bun:test';

import { contentPackFromContents } from '@pioneer/rules/rule-elements';
import { ContentKind } from '@pioneer/rules/sdk';

import { secretsOfMagicPack, tianXiaCharacterGuidePack, treasureVaultPack } from './json-packs';
import { bookOfTheDeadPack, impossibleLandsPack } from './ogl-packs';
import {
  chelaxInfernalInheritancePack,
  draconicCodexPack,
  hellbreakersPack,
  hellsDestinyPack,
  highSeasPack,
  shiningKingdomsPack,
} from './orc-packs';

const BOOKS = [
  {
    book: 'Shining Kingdoms',
    load: shiningKingdomsPack,
    kinds: ['Bacallia', 'Cragstone Bear', 'Giant Rock Tuatara', 'Gray Bladeling', 'Keulia', 'Severed Head'],
  },
  {
    book: 'Book of the Dead',
    load: bookOfTheDeadPack,
    kinds: ['Ghost', 'Skeletal Mount', 'Skeletal Servant', 'Vampiric Animal', 'Zombie'],
  },
  {
    book: 'Cheliax, Infernal Inheritance',
    load: chelaxInfernalInheritancePack,
    kinds: ['Goblin Dog', 'Knurled Worm', 'Regal Toad', 'Thorngrip Shuffler', 'Yzobu'],
  },
  {
    book: 'Tian Xia Character Guide',
    load: tianXiaCharacterGuidePack,
    kinds: ['Durian Crab', 'Hermit Krait', 'Sundaflora', 'Tikar Urchinpad', 'Yzobu'],
  },
  { book: 'High Seas', load: highSeasPack, kinds: ['Cephalopod', 'Iridescent Salamander', 'Pufferfish', 'Silt Frog'] },
  { book: 'Treasure Vault', load: treasureVaultPack, kinds: ['Oozeform Chair', 'Rootball Chair'] },
  { book: 'Draconic Codex', load: draconicCodexPack, kinds: ['Riding Dragonet'] },
  { book: 'Impossible Lands', load: impossibleLandsPack, kinds: ['Water Wraith'] },
  { book: 'Secrets of Magic', load: secretsOfMagicPack, kinds: ['Shadow Hound'] },
  { book: 'Hellbreakers', load: hellbreakersPack, kinds: ['Isgeri Boarhound'] },
  { book: "Hell's Destiny", load: hellsDestinyPack, kinds: ['Thruneosaurus Rex'] },
] as const;

describe.each(BOOKS)('$book companion species', ({ load, kinds }) => {
  test('holds exactly the animal companions the book prints', async () => {
    const entries = contentPackFromContents(await load()).otherEntries;
    const species = entries.filter(({ kind }) => kind === ContentKind.CompanionSpecies);

    expect(species.map(({ name }) => String(name)).toSorted()).toEqual([...kinds]);
  });

  test('every kind has a stat block, a Support Benefit and a maneuver action of the pack named for it', async () => {
    const entries = contentPackFromContents(await load()).otherEntries;
    const actions = entries.filter(({ kind }) => kind === ContentKind.Action);

    const lacking = entries
      .filter(({ kind }) => kind === ContentKind.CompanionSpecies)
      .flatMap(({ name, data }) => {
        const block = 'block' in data ? data.block : undefined;
        const action = actions.find(({ slug }) => slug === block?.maneuverAction);

        const complete =
          block !== undefined &&
          block.attacks.length > 0 &&
          block.support !== undefined &&
          (block.supportRules ?? []).length > 0 &&
          action !== undefined &&
          String(action.name) === block.maneuver;

        return complete ? [] : [String(name)];
      });

    expect(lacking).toEqual([]);
  });
});

describe('mindless kinds', () => {
  test('only a mindless companion lacks an extra skill', async () => {
    const entries = contentPackFromContents(await bookOfTheDeadPack()).otherEntries;

    const skills = Object.fromEntries(
      entries
        .filter(({ kind }) => kind === ContentKind.CompanionSpecies)
        .map(({ name, data }) => [String(name), 'block' in data ? (data.block.extraSkill ?? 'none') : 'no block']),
    );

    expect(skills).toEqual({
      Ghost: 'stealth',
      'Skeletal Mount': 'none',
      'Skeletal Servant': 'none',
      'Vampiric Animal': 'survival',
      Zombie: 'none',
    });
  });

  test('the skeletal mount is mindless and a mount as two separate lines', async () => {
    const entries = contentPackFromContents(await bookOfTheDeadPack()).otherEntries;

    const mount = entries.find(
      ({ kind, name }) => kind === ContentKind.CompanionSpecies && String(name) === 'Skeletal Mount',
    );

    expect(mount?.data).toMatchObject({ block: { special: ['mindless', 'mount'] } });
  });
});
