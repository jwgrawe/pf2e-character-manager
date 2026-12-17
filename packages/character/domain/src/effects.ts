import { kindOption } from '@pioneer/rules/grants';
import type { ContentLookup, GrantRoot } from '@pioneer/rules/grants';
import { RuleElementKey } from '@pioneer/rules/rule-elements';
import type { ContentRegistry, RuleElement } from '@pioneer/rules/rule-elements';
import {
  ContentId,
  ContentKind,
  DurationUnit,
  EffectBadgeType,
  EffectDurationType,
  EffectExpiry,
  HitPoints,
  MagicTraditionSchema,
  OriginHopKind,
  RollOption,
  SpellRank,
  Trait,
} from '@pioneer/rules/sdk';
import type { BadgeReevaluation, DamageFormula, DurationCount, EffectData, OriginHop } from '@pioneer/rules/sdk';
import { Pg, Uuid } from '@pioneer/shared/kernel';
import type { ValueOf } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { ActiveSpellId } from './active-spell-id';
import { CharacterId } from './character-fields';
import { formRanks } from './effect-form-ranks';

/** The most effects a character has active at once, however many sources they come from. */
export const EFFECTS_MAX = 64;

/** The trait that makes effects exclusive (`effect-exclusivity.ts`). */
const POLYMORPH = Trait.parse('polymorph');

/**
 * Whether an effect is a polymorph effect: it has the trait, or sets a battle form. Foundry's spell effects (Plant Form,
 * Dragon Form) carry no traits, only the `BattleForm` rule.
 */
export function isPolymorphEntry(traits: ReadonlyArray<Trait>, rules: ReadonlyArray<RuleElement>): boolean {
  return traits.includes(POLYMORPH) || rules.some(({ key }) => key === RuleElementKey.BattleForm);
}

/** The longest an ally's name runs on an effect's source. */
const ALLY_NAME_MAX = 80;

/** The name of the ally an effect came from. */
export const EffectAllyName = z.string().trim().min(1).max(ALLY_NAME_MAX).brand<'EffectAllyName'>();

export type EffectAllyName = z.infer<typeof EffectAllyName>;

/** Rounds in each unit of time: a round is 6 seconds, so a minute is 10 rounds. */
const ROUNDS_PER_UNIT = {
  [DurationUnit.Round]: 1,
  [DurationUnit.Minute]: 10,
  [DurationUnit.Hour]: 600,
  [DurationUnit.Day]: 14_400,
} as const satisfies Record<DurationUnit, number>;

/** One effect on a character, apart from its content: an instance may be removed or changed on its own. */
export const EffectInstanceId = Uuid.brand<'EffectInstanceId'>();

export type EffectInstanceId = z.infer<typeof EffectInstanceId>;

/** A count of rounds an effect has left. A day is 14,400 rounds, so it is more than a smallint holds. */
export const EffectRounds = Pg.integer().positive().brand<'EffectRounds'>();

export type EffectRounds = z.infer<typeof EffectRounds>;

/** The uses an effect has left: a boon with a number of uses counts down as they are spent and ends at zero, so never 0. */
export const EffectUses = Pg.smallint().positive().brand<'EffectUses'>();

export type EffectUses = z.infer<typeof EffectUses>;

/** The number an effect's badge shows. */
export const EffectBadgeValue = Pg.smallint().brand<'EffectBadgeValue'>();

export type EffectBadgeValue = z.infer<typeof EffectBadgeValue>;

/** Who an effect comes from. The sheet writes to no one else's sheet, so an ally's buff is recorded here by its giver. */
export const EffectSourceKind = { Self: 'self', Ally: 'ally', Gm: 'gm' } as const;

export type EffectSourceKind = ValueOf<typeof EffectSourceKind>;

export const EffectSourceSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal(EffectSourceKind.Self) }),
  z.strictObject({
    kind: z.literal(EffectSourceKind.Ally),
    name: EffectAllyName,
    /** The campaign character the buff came from, when it was picked from the party rather than typed. */
    characterId: CharacterId.optional(),
  }),
  z.strictObject({ kind: z.literal(EffectSourceKind.Gm) }),
]);

export type EffectSource = z.infer<typeof EffectSourceSchema>;

/** An effect the character applied to itself. */
export const SELF: EffectSource = { kind: EffectSourceKind.Self };

/**
 * An effect active on a character, as an input: which effect, who it came from, the rounds it has left (none for one
 * with no clock: until the turn ends, the encounter ends or someone removes it), the uses it has left when it counts
 * down uses instead, when it ends once they run out,
 * whether it is sustained, the active spell that cast it (sustaining it recreates a destroyed shield it gave), and
 * the number its badge shows. What it does to the statistics is the content's rules, worked out on every read.
 */
export const ActiveEffectSchema = z.strictObject({
  id: EffectInstanceId,
  effect: ContentId,
  source: EffectSourceSchema.default(SELF),
  remaining: EffectRounds.optional(),
  /** The uses a boon has left; spending the last one ends it. */
  uses: EffectUses.optional(),
  expiry: z.enum(EffectExpiry).optional(),
  sustained: z.boolean().optional(),
  badge: EffectBadgeValue.optional(),
  /** The form chosen when a polymorph effect was applied, as the roll option its choice sets (`plant-form:arboreal`). */
  form: RollOption.optional(),
  /** The spell rank a polymorph effect was cast at, which heightens its form. */
  rank: SpellRank.optional(),
  /** The tradition of the spellcasting entry the effect was cast with, which the effect's own rules can ask about. */
  tradition: MagicTraditionSchema.optional(),
  spell: ActiveSpellId.optional(),
  /** The temporary Hit Points the effect gave when applied, so ending it takes back what it gave and no more. */
  tempHp: HitPoints.optional(),
});

export type ActiveEffect = z.infer<typeof ActiveEffectSchema>;

export const ActiveEffectsSchema = z.array(ActiveEffectSchema).max(EFFECTS_MAX).default([]);

/** The rounds `count` of `unit` last. */
export function durationRounds(count: DurationCount, unit: DurationUnit): EffectRounds {
  return EffectRounds.parse(count * ROUNDS_PER_UNIT[unit]);
}

/** The badge an effect starts with, as the content gives it: a counter's bounds, or a formula to roll. */
export type EffectBadgeTerms =
  | {
      readonly type: typeof EffectBadgeType.Counter;
      readonly value: EffectBadgeValue;
      readonly min: EffectBadgeValue | undefined;
      readonly max: EffectBadgeValue | undefined;
      readonly loop: boolean;
    }
  | {
      readonly type: typeof EffectBadgeType.Formula;
      readonly formula: DamageFormula;
      /** When the badge rolls again, if it does. */
      readonly reevaluate?: BadgeReevaluation;
    };

/** A counter badge's terms. */
export type CounterTerms = Extract<EffectBadgeTerms, { type: typeof EffectBadgeType.Counter }>;

/** What applying an effect starts from, read from its content: the clock, when it ends, and the badge. */
export interface EffectTerms {
  readonly remaining: EffectRounds | undefined;
  /** The uses it starts with, for a boon that counts uses down. */
  readonly uses?: EffectUses;
  readonly expiry: EffectExpiry | undefined;
  readonly sustained: boolean;
  readonly badge: EffectBadgeTerms | undefined;
  /** Whether it has the polymorph trait, so a newer polymorph effect replaces it. */
  readonly polymorph?: boolean;
  /** The lowest rank each form of its choice can be picked at; a form without an entry has no lowest. */
  readonly formRanks?: ReadonlyMap<RollOption, SpellRank>;
}

/** The effects the content has, by id. */
export type EffectContent = ReadonlyMap<ContentId, EffectTerms>;

/** No effect content, for edits that don't read it. */
export const NO_EFFECTS: EffectContent = new Map();

/** A counter counts from 1 unless the content says otherwise, as Foundry's badges do. */
const COUNTER_FLOOR = 1;

/** The counter terms of `badge`: it starts at its value, counts up from its floor and ends at its last label when it has labels. */
function counterTerms(
  badge: Extract<NonNullable<EffectData['badge']>, { type: typeof EffectBadgeType.Counter }>,
): CounterTerms {
  const value = EffectBadgeValue.parse(badge.value);
  const min = EffectBadgeValue.parse(badge.min ?? Math.min(badge.value, COUNTER_FLOOR));
  const labelled = badge.labels === undefined ? undefined : EffectBadgeValue.parse(min + badge.labels.length - 1);
  const max = badge.max === undefined ? labelled : EffectBadgeValue.parse(badge.max);

  return { type: EffectBadgeType.Counter, value, min, max, loop: badge.loop === true };
}

function badgeTerms(badge: EffectData['badge']): EffectBadgeTerms | undefined {
  if (badge === undefined) {
    return undefined;
  }

  if (badge.type === EffectBadgeType.Counter) {
    return counterTerms(badge);
  }

  return badge.reevaluate === undefined
    ? { type: EffectBadgeType.Formula, formula: badge.formula }
    : { type: EffectBadgeType.Formula, formula: badge.formula, reevaluate: badge.reevaluate };
}

/**
 * What applying `data` starts from. A timed effect lasts its duration in rounds and ends at its `expiry`, the start of
 * a turn when the content names none. A turn effect has no clock but ends at its expiry; the encounter and unlimited
 * effects have neither. A boon with uses has neither clock; it starts with its uses and ends when they are spent.
 */
export function effectTerms(data: EffectData, polymorph = false): EffectTerms {
  const { duration } = data;
  const badge = badgeTerms(data.badge);

  switch (duration.type) {
    case EffectDurationType.Time: {
      return {
        remaining: durationRounds(duration.count, duration.unit),
        expiry: duration.expiry ?? EffectExpiry.TurnStart,
        sustained: duration.sustained === true,
        badge,
        polymorph,
      };
    }

    case EffectDurationType.Turn: {
      return { remaining: undefined, expiry: duration.expiry, sustained: false, badge, polymorph };
    }

    case EffectDurationType.Encounter:
    case EffectDurationType.Unlimited: {
      return { remaining: undefined, expiry: undefined, sustained: false, badge, polymorph };
    }

    case EffectDurationType.Uses: {
      return {
        remaining: undefined,
        uses: EffectUses.parse(duration.count),
        expiry: undefined,
        sustained: false,
        badge,
        polymorph,
      };
    }

    default: {
      return duration satisfies never;
    }
  }
}

/** The effects of the registry's packs, by id; the last pack's entry wins, as in the registry. */
export function effectContent(registry: ContentRegistry): EffectContent {
  const entries = registry.packs.flatMap((pack) => pack.otherEntries);

  return new Map(
    entries.flatMap((entry) =>
      entry.kind === ContentKind.Effect
        ? [
            [
              entry.id,
              {
                ...effectTerms(entry.data, isPolymorphEntry(entry.traits, entry.rules)),
                formRanks: formRanks(entry.rules),
              },
            ] as const,
          ]
        : [],
    ),
  );
}

/**
 * `self:effect:<slug>:badge:<value>` for each effect whose badge shows a number, so a rule can ask how far it has
 * counted (Shield (Amped) keeps its AC bonus while all three layers stand).
 */
export function badgeOptions(effects: ReadonlyArray<ActiveEffect>, lookup: ContentLookup): ReadonlyArray<RollOption> {
  return effects.flatMap(({ effect, badge }): Array<RollOption> => {
    const found = lookup.entry(effect);
    const base = found === undefined ? undefined : kindOption(found.kind, found.slug);

    return base === undefined || badge === undefined ? [] : [RollOption.parse(`${base}:badge:${badge}`)];
  });
}

/** The permanent boons as roots of the effective set, each behind an effect hop, so their rules show in breakdowns for good. */
export function boonRoots(boons: ReadonlyArray<ContentId>): ReadonlyArray<GrantRoot> {
  return boons.map((effect): GrantRoot => ({ entry: effect, hop: { kind: OriginHopKind.Effect, effect } }));
}

/**
 * The effects as roots of the effective set, each behind an effect hop, so their modifiers show in breakdowns until
 * they end. The hop carries no badge yet, so a badge changes what the sheet shows but not what the effect grants.
 */
export function effectRoots(effects: ReadonlyArray<ActiveEffect>): ReadonlyArray<GrantRoot> {
  return effects.map(({ effect, rank, tradition }): GrantRoot => {
    const hop: OriginHop = { kind: OriginHopKind.Effect, effect };

    if (rank !== undefined) {
      hop.rank = rank;
    }

    if (tradition !== undefined) {
      hop.tradition = tradition;
    }

    return { entry: effect, hop };
  });
}
