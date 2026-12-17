import { RuleElementKey } from '@pioneer/rules/rule-elements';
import type { ContentRegistry, RuleElement } from '@pioneer/rules/rule-elements';
import { ContentId, ContentKind, Selector } from '@pioneer/rules/sdk';
import type {
  Attribute,
  ClassRole,
  ContentText,
  HitPoints,
  MagicTradition,
  Proficiency,
  RichText,
  SkillCount,
  SourceRef,
} from '@pioneer/rules/sdk';

import { seededPicks } from './pick-source';
import type { Seed } from './pick-source';
import { pickOne } from './picks';

/** A statistic a class starts with a rank in, by selector: Perception, a save, a weapon or armor category. */
export interface ClassProficiency {
  readonly selector: Selector;
  readonly rank: Proficiency;
}

/** A class as a picker row reads it. */
export interface ClassOption {
  readonly id: ContentId;
  readonly name: ContentText;
  /** The attributes its key attribute may be; empty when a class feature picks it (the psychic's subconscious mind). */
  readonly keyAttribute: ReadonlyArray<Attribute>;
  readonly hitPoints: HitPoints;
  /** The skills it trains outright, as selectors (`skill:athletics`); the player picks `additionalSkills` more. */
  readonly trained: ReadonlyArray<Selector>;
  readonly additionalSkills: SkillCount;
  /** The traditions of the spellcasting its features give; none for a class that casts no spells. */
  readonly traditions: ReadonlyArray<MagicTradition>;
  /** The ranks it starts with, skills aside. */
  readonly proficiencies: ReadonlyArray<ClassProficiency>;
  /** The roles it plays, for filtering classes by play style; none for a class that sets no role. */
  readonly roles: ReadonlyArray<ClassRole>;
  readonly sources: ReadonlyArray<SourceRef>;
}

/** A subclass (a doctrine, muse, order or school) as a picker row reads it: a class feature and what it says. */
export interface SubclassOption {
  readonly id: ContentId;
  readonly name: ContentText;
  readonly description: RichText;
  readonly sources: ReadonlyArray<SourceRef>;
}

/** What the class pickers read: each loaded class, and each class feature a subclass slot may offer. */
export interface ClassPickerContent {
  /** By name. */
  readonly classes: ReadonlyArray<ClassOption>;
  /** By id: the class features, which is what a subclass is. */
  readonly features: ReadonlyMap<ContentId, SubclassOption>;
  /** The traditions of a class feature's spellcasting, by feature id. */
  readonly traditions: ReadonlyMap<ContentId, ReadonlyArray<MagicTradition>>;
}

/** The classes that play `role`, in the order given. */
export function classesForRole(classes: ReadonlyArray<ClassOption>, role: ClassRole): ReadonlyArray<ClassOption> {
  return classes.filter((option) => option.roles.includes(role));
}

/** One class that plays `role`, drawn by `seed`: the same seed and classes give the same class. None when no class plays it. */
export function classForRole(
  classes: ReadonlyArray<ClassOption>,
  role: ClassRole,
  seed: Seed,
): ClassOption | undefined {
  const outcome = pickOne(seededPicks(seed), classesForRole(classes, role));

  return outcome.ok ? outcome.picked : undefined;
}

/** Class content already read, by registry: a registry's packs never change once loaded. */
const READ = new WeakMap<ContentRegistry, ClassPickerContent>();

/** The registry's classes and class features with the facts a picker shows; read once per registry. */
export function classPickerContent(registry: ContentRegistry): ClassPickerContent {
  const read = READ.get(registry) ?? readClasses(registry);
  READ.set(registry, read);

  return read;
}

const SKILL_PREFIX = 'skill:';

/** Whether a rule applies from the start: it carries no predicate, so no level or choice gates it. */
const unconditional = (rule: RuleElement): boolean => rule.predicate === undefined || rule.predicate.length === 0;

/** The `Proficiency` elements `rules` raise outright, in order. */
function startingRanks(rules: ReadonlyArray<RuleElement>): Array<ClassProficiency> {
  return rules.flatMap((rule): Array<ClassProficiency> => {
    if (rule.key !== RuleElementKey.Proficiency || !unconditional(rule)) {
      return [];
    }

    const selector = Selector.safeParse(rule.selector);

    return selector.success ? [{ selector: selector.data, rank: rule.rank }] : [];
  });
}

/** The traditions of the spellcasting entries `rules` give, each once. */
function traditionsOf(rules: ReadonlyArray<RuleElement>): Array<MagicTradition> {
  const found = rules.flatMap((rule): Array<MagicTradition> =>
    rule.key === RuleElementKey.SpellcastingEntry ? [rule.tradition] : [],
  );

  return [...new Set(found)];
}

/** The ids `rules` grant outright by their id. */
function grantedIds(rules: ReadonlyArray<RuleElement>): Array<ContentId> {
  return rules.flatMap((rule): Array<ContentId> => {
    if (rule.key !== RuleElementKey.GrantItem) {
      return [];
    }

    const item = ContentId.safeParse(rule.item);

    return item.success ? [item.data] : [];
  });
}

function readClasses(registry: ContentRegistry): ClassPickerContent {
  const entries = registry.packs.flatMap((pack) => pack.otherEntries);

  const traditions = new Map(
    entries.flatMap((entry) =>
      entry.kind === ContentKind.ClassFeature ? [[entry.id, traditionsOf(entry.rules)] as const] : [],
    ),
  );

  const features = new Map(
    entries.flatMap((entry) =>
      entry.kind === ContentKind.ClassFeature
        ? [
            [
              entry.id,
              { id: entry.id, name: entry.name, description: entry.description, sources: entry.sources },
            ] as const,
          ]
        : [],
    ),
  );

  const classes = entries.flatMap((entry): Array<ClassOption> => {
    if (entry.kind !== ContentKind.Class) {
      return [];
    }

    const ranks = startingRanks(entry.rules);
    const granted = grantedIds(entry.rules).flatMap((id) => traditions.get(id) ?? []);

    return [
      {
        id: entry.id,
        name: entry.name,
        keyAttribute: entry.data.keyAttribute,
        hitPoints: entry.data.hitPoints,
        trained: ranks.filter((each) => each.selector.startsWith(SKILL_PREFIX)).map((each) => each.selector),
        additionalSkills: entry.data.additionalSkills,
        traditions: [...new Set(granted)],
        proficiencies: ranks.filter((each) => !each.selector.startsWith(SKILL_PREFIX)),
        roles: entry.data.roles ?? [],
        sources: entry.sources,
      },
    ];
  });

  return {
    classes: classes.toSorted((left, right) => left.name.localeCompare(right.name)),
    features,
    traditions,
  };
}
