import type { ContentEntry } from '@pioneer/rules/rule-elements';
import {
  Attribute,
  BlockKind,
  contentKey,
  ContentKind,
  ContentText,
  InlineKind,
  PredicateNumber,
  predicateOf,
  Proficiency,
  RollOption,
  SanctificationModal,
} from '@pioneer/rules/sdk';
import type { ContentKey, Predicate, PredicateStatement, PrerequisiteClause, RichText } from '@pioneer/rules/sdk';

import { companionClause } from './prerequisite-companions';
import { NAMED_KINDS, normalise, prerequisiteNames } from './prerequisite-names';
import type { PrerequisiteNames } from './prerequisite-names';

/**
 * A word after a name that says which kind it is: "leaf leshy heritage", "Cat Fall skill feat".
 */
const KIND_WORDS: ReadonlyMap<string, ReadonlyArray<ContentKind>> = new Map([
  ['feat', [ContentKind.Feat]],
  ['skill feat', [ContentKind.Feat]],
  ['ancestry feat', [ContentKind.Feat]],
  ['class feat', [ContentKind.Feat]],
  ['heritage', [ContentKind.Heritage]],
  ['ancestry', [ContentKind.Ancestry]],
  ['class', [ContentKind.Class]],
  ['deity', [ContentKind.Deity]],
]);

const ATTRIBUTE_WORDS: ReadonlyMap<string, Attribute> = new Map([
  ['strength', Attribute.Strength],
  ['dexterity', Attribute.Dexterity],
  ['constitution', Attribute.Constitution],
  ['intelligence', Attribute.Intelligence],
  ['wisdom', Attribute.Wisdom],
  ['charisma', Attribute.Charisma],
]);

/** A rank word as Foundry numbers it in `skill:<skill>:rank`: trained 1 to legendary 4. */
const RANK_WORDS: ReadonlyMap<string, number> = new Map(
  Object.values(Proficiency).map((rank, index): [string, number] => [rank, index]),
);

/** The traits a prerequisite names on the character (ADR-0048): `self:trait:holy`. */
const TRAIT_WORDS: ReadonlySet<string> = new Set(['holy', 'unholy']);

const RANK_CLAUSE = /^(?<rank>trained|expert|master|legendary) in (?<statistics>.+)$/u;

/** "trained in at least one skill", "expert in a skill": any of the skills, Lores aside. */
const ANY_SKILL = /^(?:at least one skill|a skill|any skill)$/u;
const SKILL_SELECTOR = /^skill:[a-z]+$/u;
const LORE_SELECTOR = 'skill:lore';
const ATTRIBUTE_CLAUSE = /^(?<attribute>[a-z]+) \+(?<modifier>\d)$/u;

/** Attributes that share one modifier, "Strength or Dexterity +2". */
const SHARED_ATTRIBUTE_CLAUSE = /^(?<attributes>[a-z][a-z, ]*[a-z]) \+(?<modifier>\d)$/u;

/** A legacy attribute score, "Dexterity 14": the modifier it gives, (14 − 10) / 2 = +2. */
const SCORE_CLAUSE = /^(?<attribute>[a-z]+) (?<score>1\d|2\d)$/u;
const SCORE_BASE = 10;

/** "8th level" (any ordinal suffix) or "level 8". */
const LEVEL_CLAUSE = /^(?:(?<ordinal>\d+)[a-z]{2} level|level (?<plain>\d+))$/u;
const TRAIT_SUFFIX = / trait$/u;

/** "you aren't holy", "you are not unholy", "you do not have the holy trait", "you are unholy". */
const SELF_TRAIT_CLAUSE =
  /^you (?<negation>aren't |are not |do not have the |don't have the )?(?:are )?(?<trait>holy|unholy)(?: trait)?$/u;

/** "you are not sanctified with the holy or unholy trait", "you aren't sanctified". */
const UNSANCTIFIED_CLAUSE = /^you (?:aren't|are not) sanctified(?: with the holy or unholy trait)?$/u;

/** "follower of a specific religion", "worshipper of a deity", "you worship a deity". */
const ANY_DEITY_CLAUSE =
  /^(?:(?:a )?(?:follower|worshipper|worshiper) of a (?:specific )?|you (?:follow|worship) a )(?:deity|god|religion|religion or philosophy)$/u;

/** "worshipper of Lamashtu", "follower of Torag or Angradd", "worships Zon-Kuthon", "you worship Pharasma". */
const NAMED_DEITY_CLAUSE =
  /^(?:(?:a )?(?:follower|worshipper|worshiper) of |worships |you (?:follow|worship) )(?<deities>.+)$/u;

/** A cleric's divine font as its `ChoiceSet` writes it (`rollOption: divine-font`): Player Core's heal or harm. */
const FONT_WORDS: ReadonlyMap<string, string> = new Map([
  ['healing font', 'divine-font:heal'],
  ['harmful font', 'divine-font:harm'],
]);

/** Where a deity's sanctification is written; every deity sets one of these (`grant-lookup.ts`). */
const SANCTIFICATION_PREFIX = 'deity:primary:sanctification';
const SANCTIFIED_TRAITS = ['holy', 'unholy'] as const;

/**
 * The kind words a list says once for all its items: "Acrobat, Celebrity, or Gladiator Dedication" is three
 * dedications, "armor, construct, or weapon innovation" three innovations.
 */
const SHARED_KIND_WORDS = /(?<words> (?:dedication|innovation|instinct|racket|hybrid study|methodology|cause|order|muse|mystery|bloodline|patron|doctrine|style|way|implement|school))$/u;

/** The words joining a list's last item: "A, B, or C", "A or B", "A and B". Text is normalised to single spaces. */
const LIST_JOIN = /,? (?:or|and) /gu;
const OR_JOIN = / or /u;
const AND_JOIN = / and /u;

/** How a list's items combine; undefined for one item, or a list that mixes "and" and "or". */
type Conjunction = 'and' | 'or';

interface ListOf {
  readonly items: ReadonlyArray<string>;
  readonly conjunction: Conjunction | undefined;
}

/** "A, B, or C" as its items and how they combine; undefined when it mixes "and" and "or". */
function listOf(words: string): ListOf | undefined {
  const items = words.replaceAll(LIST_JOIN, ', ').split(', ');

  if (items.length === 1) {
    return { items, conjunction: undefined };
  }

  const or = OR_JOIN.test(words);
  const and = AND_JOIN.test(words);

  if (or === and) {
    // Both, or neither ("A, B"): which one holds is not said.
    return undefined;
  }

  return { items, conjunction: or ? 'or' : 'and' };
}

/** The statements for each item, combined as the list says; undefined when any item does not parse. */
function combined(
  words: string,
  item: (each: string) => PredicateStatement | undefined,
): ReadonlyArray<PredicateStatement> | undefined {
  const list = listOf(words);
  const statements = list?.items.map((each) => item(each));

  if (list === undefined || statements === undefined || !statements.every((each) => each !== undefined)) {
    return undefined;
  }

  return list.conjunction === 'or' ? [{ or: statements }] : statements;
}

/** At least `rank` in one statistic: `{ "gte": ["skill:athletics:rank", 1] }`. */
function rankStatement(statistic: string, rank: number, names: PrerequisiteNames): PredicateStatement | undefined {
  const selector = names.statistics.get(statistic);
  const option = RollOption.safeParse(`${selector}:rank`);

  return selector === undefined || !option.success ? undefined : { gte: [option.data, PredicateNumber.parse(rank)] };
}

/** "trained in Athletics", "master in Arcana, Nature, Occultism, or Religion", "trained in Nature and Religion". */
function rankClause(clause: string, names: PrerequisiteNames): ReadonlyArray<PredicateStatement> | undefined {
  const { rank, statistics } = RANK_CLAUSE.exec(clause)?.groups ?? {};

  if (rank === undefined || statistics === undefined) {
    return undefined;
  }

  const value = RANK_WORDS.get(rank);

  if (value !== undefined && ANY_SKILL.test(statistics)) {
    const skills = [...names.statistics]
      .filter(([, selector]) => SKILL_SELECTOR.test(selector) && selector !== LORE_SELECTOR)
      .flatMap(([statistic]) => rankStatement(statistic, value, names) ?? []);

    return skills.length === 0 ? undefined : [{ or: skills }];
  }

  return value === undefined ? undefined : combined(statistics, (statistic) => rankStatement(statistic, value, names));
}

/** The modifier a clause asks for: "+2" as printed, or a legacy score's, "14" (+2). */
function attributeModifier(clause: string): { readonly word: string | undefined; readonly modifier: string | undefined } {
  const printed = ATTRIBUTE_CLAUSE.exec(clause)?.groups;

  if (printed !== undefined) {
    return { word: printed['attribute'], modifier: printed['modifier'] };
  }

  const { attribute, score } = SCORE_CLAUSE.exec(clause)?.groups ?? {};

  return {
    word: attribute,
    modifier: score === undefined ? undefined : String(Math.floor((Number(score) - SCORE_BASE) / 2)),
  };
}

/** `{ "gte": ["attribute:str:mod", 2] }` for "Strength" and "2"; none for a word that isn't an attribute. */
function attributeStatement(word: string, modifier: string): PredicateStatement | undefined {
  const attribute = ATTRIBUTE_WORDS.get(word);

  return attribute === undefined
    ? undefined
    : { gte: [RollOption.parse(`attribute:${attribute}:mod`), PredicateNumber.parse(Number(modifier))] };
}

/**
 * "Strength +2": `{ "gte": ["attribute:str:mod", 2] }`, as Foundry writes it; a legacy "Strength 14" the same.
 * "Strength or Dexterity +2" shares the modifier: an `or` of the two.
 */
function attributeClause(clause: string): ReadonlyArray<PredicateStatement> | undefined {
  const { word, modifier } = attributeModifier(clause);
  const single = word === undefined || modifier === undefined ? undefined : attributeStatement(word, modifier);

  if (single !== undefined) {
    return [single];
  }

  const shared = SHARED_ATTRIBUTE_CLAUSE.exec(clause)?.groups;
  const sharedModifier = shared?.['modifier'];

  return shared?.['attributes'] === undefined || sharedModifier === undefined
    ? undefined
    : combined(shared['attributes'], (each) => attributeStatement(each, sharedModifier));
}

/** "8th level": `{ "gte": ["self:level", 8] }`. */
function levelClause(clause: string): ReadonlyArray<PredicateStatement> | undefined {
  const { ordinal, plain } = LEVEL_CLAUSE.exec(clause)?.groups ?? {};
  const level = ordinal ?? plain;

  return level === undefined
    ? undefined
    : [{ gte: [RollOption.parse('self:level'), PredicateNumber.parse(Number(level))] }];
}

/** "holy", "unholy trait", "holy or unholy trait": `self:trait:holy`. */
function traitClause(clause: string): ReadonlyArray<PredicateStatement> | undefined {
  return combined(clause.replace(TRAIT_SUFFIX, ''), (word) =>
    TRAIT_WORDS.has(word) ? RollOption.parse(`self:trait:${word}`) : undefined,
  );
}

/** "you aren't holy": `{ "not": "self:trait:holy" }`; "you are unholy": `self:trait:unholy`. */
function selfTraitClause(clause: string): ReadonlyArray<PredicateStatement> | undefined {
  if (UNSANCTIFIED_CLAUSE.test(clause)) {
    return SANCTIFIED_TRAITS.map((trait) => ({ not: RollOption.parse(`self:trait:${trait}`) }));
  }

  const { negation, trait } = SELF_TRAIT_CLAUSE.exec(clause)?.groups ?? {};

  if (trait === undefined) {
    return undefined;
  }

  const option = RollOption.parse(`self:trait:${trait}`);

  return [negation === undefined ? option : { not: option }];
}

/**
 * "follower of a specific religion": the character has a deity, which sets its sanctification
 * (`deity:primary:sanctification:none`, `…:can:holy`…), one of which every deity sets. "worshipper of Lamashtu": that
 * deity, by name.
 */
function deityClause(clause: string, names: PrerequisiteNames): ReadonlyArray<PredicateStatement> | undefined {
  if (ANY_DEITY_CLAUSE.test(clause)) {
    const sanctified = Object.values(SanctificationModal).flatMap((modal) =>
      SANCTIFIED_TRAITS.map((trait) => RollOption.parse(`${SANCTIFICATION_PREFIX}:${modal}:${trait}`)),
    );

    return [{ or: [RollOption.parse(`${SANCTIFICATION_PREFIX}:none`), ...sanctified] }];
  }

  const deities = NAMED_DEITY_CLAUSE.exec(clause)?.groups?.['deities'];

  return deities === undefined
    ? undefined
    : combined(deities, (deity) => {
        const options = (names.entries.get(deity) ?? [])
          .filter(({ kind }) => kind === ContentKind.Deity)
          .map(({ option }) => option);

        return anyOf(options);
      });
}

/** "healing font", "harmful font or healing font": the font a cleric's Divine Font picked. */
function fontClause(clause: string): ReadonlyArray<PredicateStatement> | undefined {
  return combined(clause, (font) => {
    const option = FONT_WORDS.get(font);

    return option === undefined ? undefined : RollOption.parse(option);
  });
}

/** One option, or any of several; undefined for none. */
function anyOf(options: ReadonlyArray<RollOption>): PredicateStatement | undefined {
  const [only] = options;

  if (only === undefined) {
    return undefined;
  }

  return options.length === 1 ? only : { or: [...options] };
}

/** The kinds a name may be, and the name without the word that said so. */
interface NameOf {
  readonly name: string;
  readonly kinds: ReadonlyArray<ContentKind>;
}

/** "leaf leshy heritage" is the heritage Leaf Leshy; a name with no kind word may be any named kind. */
function namesOf(item: string): ReadonlyArray<NameOf> {
  const hinted = [...KIND_WORDS].flatMap(([word, kinds]) =>
    item.endsWith(` ${word}`) ? [{ name: item.slice(0, -word.length - 1), kinds }] : [],
  );

  return [{ name: item, kinds: NAMED_KINDS }, ...hinted];
}

/**
 * The option a named entry sets, or of several with that name any of theirs, its variants with a class in brackets
 * included (Animal Companion and Animal Companion (Ranger)). Undefined when nothing it may be has the name.
 */
function nameStatement(item: string, names: PrerequisiteNames): PredicateStatement | undefined {
  for (const { name, kinds } of namesOf(item)) {
    const options = [...(names.entries.get(name) ?? []), ...(names.variants.get(name) ?? [])]
      .values()
      .filter(({ kind }) => kinds.includes(kind))
      .map(({ option }) => option)
      .toArray();

    const statement = anyOf(options);

    if (statement !== undefined) {
      return statement;
    }
  }

  return anyOf(names.features.get(item) ?? []);
}

/**
 * The items of a list that says its kind once ("Acrobat or Gladiator Dedication"), each with the kind words: the last
 * item has them, the others are read with them added.
 */
function withSharedKind(clause: string): string | undefined {
  const words = SHARED_KIND_WORDS.exec(clause)?.groups?.['words'];
  const list = listOf(clause);

  if (words === undefined || list === undefined || list.items.length < 2 || list.conjunction === undefined) {
    return undefined;
  }

  const items = list.items.map((item) => (item.endsWith(words) ? item : `${item}${words}`));

  return `${items.slice(0, -1).join(', ')}, ${list.conjunction} ${items.at(-1) ?? ''}`;
}

/**
 * "Shield Block", "Rogue Dedication or Swashbuckler Dedication", "Aggressive Block or Brutish Shove", "Acrobat or
 * Gladiator Dedication". A name no feat, ancestry, heritage, class or deity has may be a class feature's or an
 * action's ("Spellstrike", "ruffian racket").
 */
function nameClause(clause: string, names: PrerequisiteNames): ReadonlyArray<PredicateStatement> | undefined {
  const whole = nameStatement(clause, names);

  if (whole !== undefined) {
    return [whole];
  }

  const items = combined(clause, (item) => nameStatement(item, names));
  const shared = items === undefined ? withSharedKind(clause) : undefined;

  return items ?? (shared === undefined ? undefined : combined(shared, (item) => nameStatement(item, names)));
}

/** One clause of a feat's prerequisites as statements; undefined when the matcher doesn't know its shape. */
function clauseStatements(clause: string, names: PrerequisiteNames): ReadonlyArray<PredicateStatement> | undefined {
  return (
    rankClause(clause, names) ??
    attributeClause(clause) ??
    levelClause(clause) ??
    traitClause(clause) ??
    selfTraitClause(clause) ??
    companionClause(clause) ??
    fontClause(clause) ??
    deityClause(clause, names) ??
    nameClause(clause, names)
  );
}

/** A feat's prerequisites read: the predicate when every clause parsed, the clauses that didn't, and each clause read. */
export interface PrerequisiteReading {
  readonly predicate: Predicate | undefined;
  readonly unparsed: ReadonlyArray<string>;
  readonly clauses: ReadonlyArray<PrerequisiteClause>;
}

/** The prerequisites as plain words, or undefined when they are anything richer than one paragraph of text. */
function prerequisiteWords(prerequisites: RichText): string | undefined {
  const [block, ...rest] = prerequisites;

  if (block?.type !== BlockKind.Paragraph || rest.length > 0) {
    return undefined;
  }

  const words = block.content.map((node) => (node.type === InlineKind.Text ? node.text : undefined));

  return words.every((word) => word !== undefined) ? words.join('') : undefined;
}

/**
 * A feat's prerequisites as a predicate (content-model.md, "Prerequisites"). The text is clauses joined by `;`, as
 * the import writes Foundry's list, each of which must hold. The predicate is only given when every clause parses: a
 * partial one would read as met while an unparsed clause may not be.
 */
export function readPrerequisites(prerequisites: RichText, names: PrerequisiteNames): PrerequisiteReading {
  const words = prerequisiteWords(prerequisites);

  if (words === undefined) {
    return { predicate: undefined, unparsed: [], clauses: [] };
  }

  const clauses = words
    .split(';')
    .map((printed) => ({ printed: printed.replaceAll(/\s+/gu, ' ').trim(), clause: normalise(printed) }))
    .filter(({ clause }) => clause !== '');

  const read = clauses.map(({ printed, clause }) => ({ printed, clause, statements: clauseStatements(clause, names) }));
  const unparsed = read.flatMap(({ clause, statements }) => (statements === undefined ? [clause] : []));

  // No clause at all says nothing, and an empty predicate would always hold.
  const predicate =
    unparsed.length === 0 && read.length > 0
      ? predicateOf(read.flatMap(({ statements }) => statements ?? []))
      : undefined;

  const clauseReads = read.map(({ printed, statements }): PrerequisiteClause => ({
    text: ContentText.parse(printed),
    predicate: statements === undefined ? undefined : predicateOf(statements),
  }));

  return { predicate, unparsed, clauses: clauseReads };
}

/** What the matcher read for one feat, to set on it. */
export interface PrerequisiteMatch {
  readonly entry: ContentKey;
  /** Set only where the feat has none, so a hand correction is never overwritten; undefined to leave it as it is. */
  readonly prerequisitePredicate: Predicate | undefined;
  /** Each clause, for a feat with several and none yet; undefined to leave it as it is. */
  readonly prerequisiteClauses: ReadonlyArray<PrerequisiteClause> | undefined;
}

/**
 * For each feat with prerequisites, what the matcher reads that it lacks: the predicate its text reads as, and each
 * clause of a text with several (a lone clause is the feat's own state). A feat that already has either keeps it, so
 * a hand correction is never overwritten.
 */
export function prerequisiteMatches(entries: ReadonlyArray<ContentEntry>): ReadonlyArray<PrerequisiteMatch> {
  const names = prerequisiteNames(entries);

  return entries.flatMap((entry) => {
    if (entry.kind !== ContentKind.Feat || entry.data.prerequisites === undefined) {
      return [];
    }

    const { prerequisites, prerequisitePredicate, prerequisiteClauses } = entry.data;
    const reading = readPrerequisites(prerequisites, names);
    const clauses = prerequisiteClauses === undefined && reading.clauses.length > 1 ? reading.clauses : undefined;
    const predicate = prerequisitePredicate === undefined ? reading.predicate : undefined;

    return predicate === undefined && clauses === undefined
      ? []
      : [
          {
            entry: contentKey(entry.pack, entry.slug),
            prerequisitePredicate: predicate,
            prerequisiteClauses: clauses,
          },
        ];
  });
}
