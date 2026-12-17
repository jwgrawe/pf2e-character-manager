import { describe, expect, test } from 'bun:test';

import { RuleElementKey } from '@pioneer/rules/rule-elements';
import type { ContentEntry, RuleElement } from '@pioneer/rules/rule-elements';
import { ContentKind } from '@pioneer/rules/sdk';

import { packEntries } from './testing/pack-entries';

/** An apparition's avatar form: the pack and class feature that print it, and what the form sets. */
interface AvatarForm {
  readonly pack: string;
  readonly feature: string;
  readonly effect: string;
  readonly speeds: Readonly<Record<string, number>>;
  readonly strikes: ReadonlyArray<string>;
  readonly immunities: ReadonlyArray<string>;
}

const AVATARS: ReadonlyArray<AvatarForm> = [
  {
    pack: 'war-of-immortals',
    feature: 'stalker-in-darkened-boughs',
    effect: 'beast-of-the-boughs',
    speeds: { land: 70, fly: 70 },
    strikes: ['devouring-jaws'],
    immunities: [],
  },
  {
    pack: 'war-of-immortals',
    feature: 'steward-of-stone-and-fire',
    effect: 'blood-of-planets',
    speeds: { land: 50, burrow: 50 },
    strikes: ['avalanche-of-molten-stone', 'cleansing-eruption'],
    immunities: ['difficult-terrain', 'greater-difficult-terrain'],
  },
  {
    pack: 'war-of-immortals',
    feature: 'echo-of-lost-moments',
    effect: 'devourer-of-lost-time',
    speeds: { land: 30, fly: 50 },
    strikes: ['devour-potential', 'scream-of-loss'],
    immunities: [],
  },
  {
    pack: 'war-of-immortals',
    feature: 'witness-to-ancient-battles',
    effect: 'general-of-endless-battle',
    speeds: { land: 70 },
    strikes: ['final-strike'],
    immunities: ['immobilized'],
  },
  {
    pack: 'war-of-immortals',
    feature: 'crafter-in-the-vault',
    effect: 'incarnate-dungeon-burrow',
    speeds: { land: 50, burrow: 50 },
    strikes: ['dungeon-trap', 'deadly-darts'],
    immunities: [],
  },
  {
    pack: 'war-of-immortals',
    feature: 'crafter-in-the-vault',
    effect: 'incarnate-dungeon-fly',
    speeds: { land: 50, fly: 50 },
    strikes: ['dungeon-trap', 'deadly-darts'],
    immunities: [],
  },
  {
    pack: 'war-of-immortals',
    feature: 'custodian-of-groves-and-gardens',
    effect: 'peaceful-reaches',
    speeds: { land: 60 },
    strikes: ['gardens-cradle', 'impose-peace'],
    immunities: ['difficult-terrain', 'greater-difficult-terrain'],
  },
  {
    pack: 'war-of-immortals',
    feature: 'monarch-of-the-fey-courts',
    effect: 'queen-of-the-winter-court',
    speeds: { land: 50, fly: 50, swim: 50 },
    strikes: ['queens-caress', 'monarchs-spite'],
    immunities: [],
  },
  {
    pack: 'war-of-immortals',
    feature: 'reveler-in-lost-glee',
    effect: 'ringmaster-of-the-dark-celebration',
    speeds: { land: 50 },
    strikes: ['ringmasters-whip', 'feast-of-the-lost'],
    immunities: ['difficult-terrain', 'greater-difficult-terrain'],
  },
  {
    pack: 'war-of-immortals',
    feature: 'vanguard-of-roaring-waters',
    effect: 'river-that-splits-the-world',
    speeds: { land: 50, swim: 70 },
    strikes: ['parting-mountains', 'crash-into-the-sea'],
    immunities: [],
  },
  {
    pack: 'war-of-immortals',
    feature: 'lurker-in-devouring-dark',
    effect: 'tentacles-from-the-dark',
    speeds: { land: 70, swim: 70 },
    strikes: ['grasping-tentacles'],
    immunities: [],
  },
  {
    pack: 'war-of-immortals',
    feature: 'impostor-in-hidden-places',
    effect: 'whisper-hiding-in-shadows',
    speeds: { land: 50, fly: 50 },
    strikes: ['shadowed-touch', 'whisper-of-despair'],
    immunities: [],
  },
  {
    pack: 'hells-destiny',
    feature: 'lamentation-of-sinister-deals',
    effect: 'cosmic-notary',
    speeds: { land: 30, fly: 50 },
    strikes: ['burning-pen', 'exacting-language'],
    immunities: [],
  },
  {
    pack: 'myth-speakers',
    feature: 'speaker-in-sibilance',
    effect: 'medusa-of-merciless-mysteries',
    speeds: { land: 60, climb: 60 },
    strikes: ['biting-hair', 'jarring-prophecy'],
    immunities: [],
  },
  {
    pack: 'myth-speakers',
    feature: 'shepherd-of-errant-winds',
    effect: 'will-of-the-winds',
    speeds: { land: 40, fly: 70 },
    strikes: ['air-blast', 'thunderclap'],
    immunities: ['difficult-terrain', 'greater-difficult-terrain'],
  },
];

const EFFECT_PREFIX = 'effect:spell-effect-avatar-';

/** The serialized heading of an `Avatar` block in a class feature's description. */
const AVATAR_HEADING = '"text":"Avatar","marks":["strong"]';

const PACKS = ['war-of-immortals', 'hells-destiny', 'myth-speakers'];

async function entryOf(pack: string, kind: 'effect' | 'class-feature', slug: string): Promise<ContentEntry> {
  const entries = await packEntries(pack, kind);
  const entry = entries.find((each) => each.slug === `${kind}:${slug}`);

  if (entry === undefined) {
    throw new Error(`${pack} has no ${kind}:${slug}`);
  }

  return entry;
}

function ruleOf(entry: ContentEntry, key: RuleElementKey): RuleElement | undefined {
  return entry.rules.find((rule) => rule.key === key);
}

describe('apparition avatar forms', () => {
  test.each(AVATARS)('$pack has Avatar ($effect) as a polymorph battle form', async ({ pack, effect, speeds }) => {
    const entry = await entryOf(pack, 'effect', `spell-effect-avatar-${effect}`);

    expect(entry.kind).toBe(ContentKind.Effect);
    expect(entry.traits.map(String)).toContain('polymorph');
    expect(ruleOf(entry, RuleElementKey.BattleForm)).toMatchObject({
      form: {
        size: 'huge',
        hasHands: true,
        tempHP: 30,
        armorClass: { modifier: '25 + @level' },
        skills: [{ skill: 'skill:athletics', modifier: 35 }],
        speeds,
      },
    });
  });

  test.each(AVATARS)(
    'Avatar ($effect) strikes at +33 with its own Strikes and links its apparition',
    async ({ pack, feature, effect, strikes }) => {
      const entry = await entryOf(pack, 'effect', `spell-effect-avatar-${effect}`);
      const apparition = await entryOf(pack, 'class-feature', feature);
      const form = ruleOf(entry, RuleElementKey.BattleForm);
      const own = form?.key === RuleElementKey.BattleForm ? (form.form.strikes ?? []) : [];

      expect(own.map(({ slug }) => String(slug))).toEqual([...strikes]);
      expect(own.map(({ modifier }) => Number(modifier))).toEqual(own.map(() => 33));
      expect(JSON.stringify(entry.description)).toContain(apparition.id);
    },
  );

  test.each(AVATARS)(
    'Avatar ($effect) gives the immunities its apparition prints',
    async ({ pack, effect, immunities }) => {
      const entry = await entryOf(pack, 'effect', `spell-effect-avatar-${effect}`);
      const given = entry.rules.flatMap((rule) => (rule.key === RuleElementKey.Immunity ? rule.type : []));

      expect(given.map(String)).toEqual([...immunities]);
    },
  );

  test('every apparition class feature with an Avatar block has a form', async () => {
    const withBlock = await Promise.all(
      PACKS.map(async (pack) => {
        const features = await packEntries(pack, 'class-feature');

        return features
          .filter((feature) => JSON.stringify(feature.description).includes(AVATAR_HEADING))
          .map(({ slug }) => `${pack}/${slug.replace('class-feature:', '')}`);
      }),
    );

    expect(new Set(withBlock.flat())).toEqual(new Set(AVATARS.map(({ pack, feature }) => `${pack}/${feature}`)));
  });

  test('every committed apparition Avatar effect is in the table', async () => {
    const committed = await Promise.all(
      PACKS.map(async (pack) => {
        const effects = await packEntries(pack, 'effect');

        return effects
          .filter(({ slug }) => slug.startsWith(EFFECT_PREFIX))
          .map(({ slug }) => `${pack}/${slug.replace(EFFECT_PREFIX, '')}`);
      }),
    );

    expect(new Set(committed.flat())).toEqual(new Set(AVATARS.map(({ pack, effect }) => `${pack}/${effect}`)));
  });
});
