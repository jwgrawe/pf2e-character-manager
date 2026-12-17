import { evaluatePredicate, Truth } from '@pioneer/rules/predicate';
import type { PredicateFacts } from '@pioneer/rules/predicate';
import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { Attribute, ContentKind, RollOptionNamespace } from '@pioneer/rules/sdk';
import type {
  AttributeModifiers,
  CompanionKind,
  CompanionTier,
  ConditionValue,
  ContentId,
  Level,
  RollOption,
  Slug,
  Trait,
} from '@pioneer/rules/sdk';

import type { AnsweredSlot } from './choices';
import { companionOptions } from './companion-options';
import type { GrantEntry } from './grant-entry';
import type { GrantedItem, GrantWalk } from './grant-walk';
import { optionOf } from './option-of';
import { byCodeUnit } from './order';
import { entryOptions } from './toggles';
import type { PlacedEntry, ToggleSlot, ToggleStates } from './toggles';

/** Where the level is written: `self:level:5`. */
const LEVEL_PREFIX = 'self:level';

/** Where each attribute modifier is written: `attribute:str:mod:2`. */
const ATTRIBUTE_PREFIX = 'attribute';

const ATTRIBUTES: ReadonlyArray<Attribute> = Object.values(Attribute);

/** Where each of the character's traits is written: `self:trait:humanoid`, `self:trait:holy`. */
const TRAIT_PREFIX = 'self:trait';

/**
 * Where each kind of entry says it is on the character, as Foundry pf2e writes it: `class:fighter`,
 * `feature:shield-block`, `self:condition:grabbed`, `deity:primary:pharasma`. Kinds that never sit on a character
 * (creatures, statistics and the rules core kinds other than conditions) set nothing, and neither does an archetype,
 * which Foundry keeps as a journal page; its feats set `feat:<slug>`. Spells and rituals set nothing by being known:
 * their options belong to a casting. Items and kits set nothing by being granted either: what a worn or held item
 * says (`armor:category:light`) comes from the inventory.
 */
const KIND_NAMESPACES: Readonly<Record<ContentKind, RollOptionNamespace | undefined>> = {
  [ContentKind.Action]: undefined,
  [ContentKind.Ancestry]: RollOptionNamespace.parse('ancestry'),
  [ContentKind.AncestryFeature]: RollOptionNamespace.parse('feature'),
  [ContentKind.Archetype]: undefined,
  [ContentKind.Armor]: undefined,
  [ContentKind.Background]: RollOptionNamespace.parse('background'),
  [ContentKind.Class]: RollOptionNamespace.parse('class'),
  [ContentKind.ClassFeature]: RollOptionNamespace.parse('feature'),
  [ContentKind.CompanionSpecies]: undefined,
  [ContentKind.Condition]: RollOptionNamespace.parse('self:condition'),
  [ContentKind.Consumable]: undefined,
  [ContentKind.Creature]: undefined,
  [ContentKind.DamageType]: undefined,
  [ContentKind.Deity]: RollOptionNamespace.parse('deity:primary'),
  [ContentKind.Effect]: RollOptionNamespace.parse('self:effect'),
  [ContentKind.Environment]: RollOptionNamespace.parse('self:environment'),
  [ContentKind.Equipment]: undefined,
  [ContentKind.Feat]: RollOptionNamespace.parse('feat'),
  [ContentKind.Heritage]: RollOptionNamespace.parse('heritage'),
  [ContentKind.Kit]: undefined,
  [ContentKind.Language]: undefined,
  [ContentKind.Ritual]: undefined,
  [ContentKind.Rune]: undefined,
  [ContentKind.Sense]: undefined,
  [ContentKind.Shield]: undefined,
  [ContentKind.Spell]: undefined,
  [ContentKind.SpellcastingTradition]: undefined,
  [ContentKind.Statistic]: undefined,
  [ContentKind.Trait]: undefined,
  [ContentKind.Treasure]: undefined,
  [ContentKind.VariantRule]: undefined,
  [ContentKind.Weapon]: undefined,
};

/** What the facts of one round are built from, apart from the situation. */
export interface FactState {
  /** Sorted, each once. */
  readonly options: ReadonlyArray<RollOption>;
  /**
   * The namespaces the character's `ChoiceSet`s write their picks to, and the options of its toggles on with a
   * suboption, known rather than situational. Sorted.
   */
  readonly known: ReadonlyArray<RollOptionNamespace>;
}

/** What one walk's set says of the character, and who said it. */
export interface CharacterFacts extends FactState {
  /** The entries that set each option; none for the level. */
  readonly setBy: ReadonlyMap<RollOption, ReadonlyArray<ContentId>>;
  readonly toggles: ReadonlyArray<ToggleSlot>;
}

/** What deriving a round's facts reads besides the walk. */
export interface FactSources {
  readonly level: Level;
  /** The character's attribute modifiers, an input; undefined for a set read without them. */
  readonly attributes?: AttributeModifiers | undefined;
  /** The kinds of companion the character has live (ADR-0079). */
  readonly companions?: ReadonlyArray<CompanionKind> | undefined;
  /** The tiers the animal companion has reached; set only while the character has a live animal companion. */
  readonly companionTiers?: ReadonlySet<CompanionTier> | undefined;
  /** The facts the walk was tested against, for `RollOption` predicates. */
  readonly facts: PredicateFacts;
  readonly toggles: ToggleStates;
}

/** `self:level:<level>`. A negative level (a creature's) cannot be written as a roll option, so it sets none. */
function levelOptions(level: Level): Array<RollOption> {
  const option = optionOf(LEVEL_PREFIX, String(level));

  return option === undefined ? [] : [option];
}

/** The options the inputs alone set, before any rule does: level, attribute modifiers and live companions. */
export function inputOptions(
  sources: Pick<FactSources, 'level' | 'attributes' | 'companions' | 'companionTiers'>,
): Array<RollOption> {
  return [
    ...levelOptions(sources.level),
    ...attributeOptions(sources.attributes),
    ...companionOptions(sources.companions, sources.companionTiers),
  ];
}

/**
 * `attribute:<attribute>:mod:<n>` for each modifier. A negative one can't be written as a roll option, and no
 * prerequisite asks for one, so it sets none: a minimum then reads as not met.
 */
function attributeOptions(attributes: AttributeModifiers | undefined): Array<RollOption> {
  return ATTRIBUTES.flatMap((attribute) => {
    const modifier = attributes?.get(attribute);

    const option =
      modifier === undefined || modifier < 0
        ? undefined
        : optionOf(`${ATTRIBUTE_PREFIX}:${attribute}:mod`, String(modifier));

    return option === undefined ? [] : [option];
  });
}

/**
 * The option an entry of `kind` named `slug` sets on the character it is on, `feat:shield-block`; undefined for a kind
 * that sets none.
 */
export function kindOption(kind: ContentKind, slug: Slug): RollOption | undefined {
  const namespace = KIND_NAMESPACES[kind];

  return namespace === undefined ? undefined : optionOf(namespace, slug);
}

/** The option `entry`'s kind sets for it, `feat:<slug>`; none for a kind that sets none. */
function kindOptions(entry: GrantEntry): Array<RollOption> {
  const option = kindOption(entry.kind, entry.slug);

  return option === undefined ? [] : [option];
}

/** A valued condition on the character, at the highest value it arrived with. */
interface Valued {
  readonly entry: GrantEntry;
  readonly value: ConditionValue;
}

/** The namespaces `entry`'s `ChoiceSet`s write their picks to. */
function pickNamespaces(entry: GrantEntry): Array<RollOptionNamespace> {
  return entry.rules.flatMap((element): Array<RollOptionNamespace> =>
    element.key === RuleElementKey.ChoiceSet && element.rollOption !== undefined ? [element.rollOption] : [],
  );
}

/**
 * The options of the toggles that are on with a suboption in force (F2): while one is picked, `<option>:<other>` is
 * known to be false rather than unknown, so a line of a mode the player didn't pick (a pet slime's other daily mode)
 * is off, not conditional. A toggle that is off leaves its suboptions to the situation, as a roll may still turn it on.
 */
function modeNamespaces(toggles: ReadonlyArray<ToggleSlot>): Array<RollOptionNamespace> {
  return toggles.flatMap(({ on, suboption, option }): Array<RollOptionNamespace> => {
    const namespace = on && suboption !== undefined ? RollOptionNamespace.safeParse(option) : undefined;

    return namespace?.success === true ? [namespace.data] : [];
  });
}

/** Records that `by` (none for the level) sets `option`. */
function tally(setBy: Map<RollOption, Array<ContentId>>, option: RollOption, by: ContentId | undefined): void {
  const setters = setBy.get(option) ?? [];

  if (by !== undefined && !setters.includes(by)) {
    setters.push(by);
  }

  setBy.set(option, setters);
}

/** Gathers what the entries on the character say of it, each entry once. */
class FactCollector {
  readonly #sources: FactSources;
  readonly #setBy = new Map<RollOption, Array<ContentId>>();
  readonly #seen = new Set<ContentId>();
  readonly #known = new Set<RollOptionNamespace>();
  readonly #toggles: Array<ToggleSlot> = [];
  readonly #valued = new Map<RollOption, Valued>();
  /** The character's traits so far, each with the first entry that gave it; and those an `ActorTraits` removes. */
  readonly #traits = new Map<Trait, ContentId>();
  readonly #removedTraits = new Map<Trait, ContentId>();

  public constructor(sources: FactSources) {
    this.#sources = sources;

    for (const option of inputOptions(sources)) {
      tally(this.#setBy, option, undefined);
    }
  }

  public get facts(): CharacterFacts {
    const known = [...this.#known].toSorted(byCodeUnit);
    const options = [...this.#setBy.keys()].toSorted(byCodeUnit);

    return { options, known, setBy: this.#setBy, toggles: this.#toggles };
  }

  /** The option the entry's kind sets, what its `RollOption` elements set, and the namespaces its picks write. */
  public item(item: PlacedEntry): void {
    const { entry } = item;

    if (this.#seen.has(entry.id)) {
      return;
    }

    this.#seen.add(entry.id);
    const set = entryOptions(item, this.#sources.facts, this.#sources.toggles);

    for (const option of [...kindOptions(entry), ...(entry.characterOptions ?? []), ...set.options]) {
      tally(this.#setBy, option, entry.id);
    }

    this.#toggles.push(...set.toggles);

    for (const namespace of [...pickNamespaces(entry), ...modeNamespaces(set.toggles)]) {
      this.#known.add(namespace);
    }

    this.#actorTraits(entry);
  }

  /** The traits an ancestry gives, and those the entry's `ActorTraits` elements add or remove while they hold. */
  #actorTraits(entry: GrantEntry): void {
    const given = (traits: ReadonlyArray<Trait>, into: Map<Trait, ContentId>): void => {
      for (const trait of traits) {
        if (!into.has(trait)) {
          into.set(trait, entry.id);
        }
      }
    };

    given(entry.actorTraits ?? [], this.#traits);

    for (const element of entry.rules) {
      const holds =
        element.key === RuleElementKey.ActorTraits &&
        (element.predicate === undefined || evaluatePredicate(element.predicate, this.#sources.facts) === Truth.True);

      if (holds) {
        given(element.add ?? [], this.#traits);
        given(element.remove ?? [], this.#removedTraits);
      }
    }
  }

  /** `self:trait:<trait>` for each of the character's traits that no `ActorTraits` removes. */
  public traits(): void {
    for (const [trait, entry] of this.#traits) {
      const option = this.#removedTraits.has(trait) ? undefined : optionOf(TRAIT_PREFIX, trait);

      if (option !== undefined) {
        tally(this.#setBy, option, entry);
      }
    }
  }

  public answered({ option, origin }: AnsweredSlot): void {
    if (option !== undefined) {
      tally(this.#setBy, option, origin.entry);
    }
  }

  /**
   * Keeps the value `item` arrived with when it is a valued condition, and the highest yet; duplicates count. Kept by
   * the condition's option, so conditions of the same slug from different packs share one value.
   */
  public value(item: GrantedItem): void {
    const { value } = item;
    const [kind] = kindOptions(item.entry);
    const highest = kind === undefined ? undefined : this.#valued.get(kind);

    if (kind !== undefined && value !== undefined && (highest === undefined || value > highest.value)) {
      this.#valued.set(kind, { entry: item.entry, value });
    }
  }

  /** `self:condition:<slug>:<value>` for each valued condition, at its highest value only. */
  public valued(): void {
    for (const [kind, { entry, value }] of this.#valued) {
      const option = optionOf(kind, String(value));

      if (option !== undefined) {
        tally(this.#setBy, option, entry.id);
      }
    }
  }
}

/**
 * The roll options the character has once `walk`'s set is on it: its level, the option each entry's kind sets, the
 * options its `RollOption` elements set (toggles while on) and its picks' `rollOption`s; and the namespaces those
 * picks write, and those of the toggles on with a suboption in force, as known. A copy granted with `allowDuplicate` adds nothing new.
 *
 * A condition put on with a value (_frightened 2_), or a valued condition granted by another entry (at the grant's
 * value, else 1), also sets `self:condition:<slug>:<value>`. One that arrives twice keeps its highest value alone, as
 * comparisons hold if any value does.
 *
 * Each live companion's kind sets `self:companion:<kind>` (ADR-0079).
 *
 * Each of the character's traits sets `self:trait:<trait>`: its ancestry's, and those `ActorTraits` elements add, less
 * those they remove (ADR-0048).
 */
export function characterFacts(walk: GrantWalk, sources: FactSources): CharacterFacts {
  const collector = new FactCollector(sources);

  for (const item of walk.items) {
    collector.item(item);
    collector.value(item);
  }

  for (const duplicate of walk.duplicates) {
    collector.value(duplicate);
  }

  collector.valued();
  collector.traits();

  for (const slot of walk.answered) {
    collector.answered(slot);
  }

  return collector.facts;
}
