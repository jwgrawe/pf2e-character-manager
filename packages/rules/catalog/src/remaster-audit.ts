/**
 * Tells why an AoN listing row has no entry of the same name in the packs (Epic 9.7): most are naming, not gaps. A row
 * is a variant the pack models as one entry, an item activation AoN lists on its own, an action the packs hold inside
 * another entry, a price-table row, a kind the packs lack, a row another item owns, a likely AoN typo, or left for
 * review (a real gap until a person says otherwise). Nothing here guesses a gap away: a row no rule explains stays in
 * `review`.
 */
import { foldName } from '@pioneer/shared/utils';

/** Why a row has no pack entry of its name. */
export type RemasterClass =
  | 'activation'
  | 'embedded'
  | 'variant'
  | 'missing-kind'
  | 'modelled'
  | 'out-of-scope'
  | 'non-entry'
  | 'tracked'
  | 'typo'
  | 'review';

/** An AoN listing row: the page type it sits under and its name. */
export interface RemasterCandidate {
  readonly type: string;
  readonly name: string;
}

/** Rows of a book's page furniture, not content: a sidebar, a category index, the book's own source row. */
const NON_ENTRY_TYPES: ReadonlySet<string> = new Set(['Category Page', 'Sidebar', 'Source']);

/** The AoN page types the packs hold by hand because Foundry has none (remaster archetypes and deities), so their rows are not gaps. */
const TRACKED_TYPES: ReadonlySet<string> = new Set(['Archetypes', 'Deities']);

/**
 * Rows of AoN's price and gear tables: a service or a bulk line, not an item. Barding, lodging and transport prices,
 * the ammunition bundle sizes and the magazine rows belong to the entries they price.
 */
const TABLE_ROW =
  /^(?:barding|beverages?|lodging|meals?|stabling|toll|transportation|firearm ammunition|magazine|wheel chair)\b/iu;

/** The baseline rows of the equipment tables: no armor worn, an unarmed strike, the bomb weapon group. */
const BASELINE_ROWS: ReadonlySet<string> = new Set(['unarmored', 'fist', 'alchemical bomb']);

/** A row AoN gives for a set of items the pack lists one by one: "Awakened Metal Shot" is its adamantine, cold iron and silver shot. */
const GROUP_ROWS: ReadonlySet<string> = new Set(['awakened metal shot']);

/** AoN rows whose text is a template left in the name, not a name: an activation's own prose. */
const TEMPLATE_ACTION = /^(?:cast a spell;|the actions required\b)/iu;
const PLACEHOLDER = /\{\{[^}]*\}\}/gu;

/**
 * AoN page types that need a `ContentKind` nobody has built yet, so none of their rows can be an entry. Vehicles, siege
 * weapons, diseases (curses and item curses are diseases with another trait), followers, planes and creature
 * adjustments are decided in #2571; the rest wait on #1244.
 */
const MISSING_KIND_TYPES: ReadonlySet<string> = new Set([
  'Creature Adjustment',
  'Curse',
  'Curses',
  'Diseases',
  'Familiar Abilities',
  'Follower',
  'Hazard',
  'Hazards',
  'Item Curses',
  'Planes',
  'Relic Gifts',
  'Set Relics',
  'Siege Weapons',
  'Vehicles',
]);

/**
 * AoN page types the packs already model, with where each lives (docs/architecture/content-model.md, "Page types that
 * are not kinds"). A row of one is explained, not a gap in a kind.
 */
const MODELLED_TYPES: ReadonlyMap<string, string> = new Map([
  ['Animal Companion', 'class-feature'],
  ['Apparitions', 'class-feature'],
  ['Arcane Schools', 'class-feature'],
  ['Arcane Thesis', 'class-feature'],
  ['Armor Specialization', 'effect'],
  ['Bloodlines', 'class-feature'],
  ['Champion Causes', 'class-feature'],
  ['Class Kits', 'kit'],
  ['Companions', 'class-feature'],
  ['Creature Family', 'creature'],
  ['Doctrines', 'class-feature'],
  ['Domains', 'spell'],
  ['Druidic Orders', 'class-feature'],
  ['Eidolons', 'class-feature'],
  ['Epithets', 'class-feature'],
  ["Hunter's Edges", 'class-feature'],
  ['Hybrid Studies', 'class-feature'],
  ['Ikons', 'class-feature'],
  ['Implements', 'class-feature'],
  ['Innovations', 'class-feature'],
  ['Instincts', 'class-feature'],
  ['Kineticist Element', 'class-feature'],
  ['Languages', 'language'],
  ['Lessons', 'class-feature'],
  ['Methodologies', 'class-feature'],
  ['Monsters', 'creature'],
  ['Muses', 'class-feature'],
  ['Mysteries', 'class-feature'],
  ['Patron Themes', 'class-feature'],
  ['Rackets', 'class-feature'],
  ['Research Fields', 'class-feature'],
  ['Rules', 'variant-rule'],
  ['Runesmith Rune', 'class-feature'],
  ['Swashbuckler Styles', 'class-feature'],
  ['Traits', 'trait'],
  ['Ways', 'class-feature'],
  ['Weapon Critical Specialization', 'effect'],
]);

/** Guidance about building a character, not content a character can hold. */
const OUT_OF_SCOPE_TYPES: ReadonlySet<string> = new Set(['Class Sample Builds']);

/**
 * An item activation AoN lists as an action has no name of its own: the row's name is its trait list and time, however
 * it is written ("(concentrate, manipulate)", "manipulate", "1 minute (concentrate)", "concenctrate"). A real action
 * name starts with a capital, so a name with none is a trait list.
 */
const ACTIVATION_NAME = /^[\d\s(),a-z-]+$/u;

/** A precious material, alone or as armor, a shield, a weapon or an object, with its grade: "Silver Armor (Low-Grade)". */
/** A precious material at the start of a name; what follows must be an item word or a grade. */
const PRECIOUS_MATERIAL =
  /^(?:abysium|adamantine|bone|cold iron|dawnsilver|djezet|dragonhide|dreamweb|duskwood|inubrix|noqual|orichalcum|peachwood|siccatite|silver|sloughstone|sovereign steel|stone|warpglass)\b/iu;

const MATERIAL_REST =
  /^(?:armor|buckler|chunk|ingot|object|shield|specimen|tower shield|weapon)?\s*(?:\((?:low|standard|high)-grade\))?$/iu;

/** A tier or rune suffix: "(Greater)", "(+2 Greater Striking)". */
const TIER_SUFFIX = /\s*\((?:lesser|moderate|greater|major|true|\+\d[^)]*)\)$/iu;
const TIER_PREFIX = /^(?:lesser|moderate|greater|major|true)\s+/iu;
const GENERIC_MAGIC = /^magic (?:armor|weapon|scroll)\b/iu;
const RANKED_SCROLL = /^\d+(?:st|nd|rd|th)-rank\s+scroll$/iu;

/** Names shorter than this are too close to anything for a typo to mean much. */
const MIN_TYPO_LENGTH = 8;
const MAX_TYPO_DISTANCE = 2;

function editDistance(left: string, right: string): number {
  const leftChars = left.split('');
  const rightChars = right.split('');
  let previous = rightChars.map((_char, index) => index + 1);
  previous.unshift(0);

  for (const [row, leftChar] of leftChars.entries()) {
    const current = [row + 1];

    for (const [column, rightChar] of rightChars.entries()) {
      const substitution = (previous[column] ?? 0) + (leftChar === rightChar ? 0 : 1);
      current.push(Math.min(substitution, (previous[column + 1] ?? 0) + 1, (current[column] ?? 0) + 1));
    }

    previous = current;
  }

  return previous.at(-1) ?? 0;
}

/** A pack name one or two edits from the row's name, in a name long enough to mean it. */
function nearTypo(name: string, packNames: ReadonlySet<string>): boolean {
  const normal = foldName(name);

  return (
    normal.length >= MIN_TYPO_LENGTH &&
    [...packNames].some(
      (other) =>
        Math.abs(other.length - normal.length) <= MAX_TYPO_DISTANCE && editDistance(normal, other) <= MAX_TYPO_DISTANCE,
    )
  );
}

const STOP_WORDS: ReadonlySet<string> = new Set(['a', 'and', 'of', 'the']);

/** The words of a name that carry its meaning, in no order: AoN and the packs differ in articles and word order. */
function words(name: string): ReadonlyArray<string> {
  return foldName(name)
    .split(' ')
    .filter((word) => word !== '' && !STOP_WORDS.has(word));
}

const wordsOfPackNames = new WeakMap<ReadonlySet<string>, ReadonlyArray<ReadonlySet<string>>>();

function packWords(packNames: ReadonlySet<string>): ReadonlyArray<ReadonlySet<string>> {
  const known = wordsOfPackNames.get(packNames);

  if (known !== undefined) {
    return known;
  }

  const built = [...packNames].map((name) => new Set(words(name)));
  wordsOfPackNames.set(packNames, built);

  return built;
}

/** Words a row may add to a pack name it extends: a plural or an item noun ("Backpack Catapult Stones"). */
const EXTRA_ROW_WORDS = 1;

/** Words a pack name may add to a row it extends: a maker, a type ("Dr. Ushernacht's Astonishing Ink (Minor)"). */
const EXTRA_PACK_WORDS = 3;

const MIN_REORDER_WORDS = 2;

/** Whether the row's words all sit in one pack name, or a pack name's words all sit in the row, in any order. */
function isReordered(name: string, packNames: ReadonlySet<string>): boolean {
  const row = new Set(words(name));

  return (
    row.size >= MIN_REORDER_WORDS &&
    packWords(packNames).some((pack) => {
      const shared = [...row].filter((word) => pack.has(word)).length;

      return (
        (shared === row.size && pack.size <= row.size + EXTRA_PACK_WORDS) ||
        (shared === pack.size && pack.size >= MIN_REORDER_WORDS && row.size <= pack.size + EXTRA_ROW_WORDS)
      );
    })
  );
}

/** A group row whose parenthetical is a pack name: "Awakened Metal Shot (Awakened Silver Shot)". */
function namesAPackEntry(name: string, packNames: ReadonlySet<string>): boolean {
  const inner = /\((?<inner>[^)]+)\)\s*$/u.exec(name)?.groups?.['inner'];

  return inner !== undefined && packNames.has(foldName(inner));
}

function isVariant(name: string, packNames: ReadonlySet<string>): boolean {
  if (
    (PRECIOUS_MATERIAL.test(name) && MATERIAL_REST.test(name.replace(PRECIOUS_MATERIAL, '').trim())) ||
    GENERIC_MAGIC.test(name) ||
    RANKED_SCROLL.test(name) ||
    GROUP_ROWS.has(foldName(name)) ||
    namesAPackEntry(name, packNames)
  ) {
    return true;
  }

  const base = foldName(name.replace(TIER_SUFFIX, '').replace(TIER_PREFIX, ''));

  return (base !== foldName(name) && packNames.has(base)) || isReordered(name, packNames);
}

/** The class an AoN page type gives all its rows, or nothing when its rows are judged by name. */
function classifyPageType(type: string): RemasterClass | undefined {
  if (NON_ENTRY_TYPES.has(type)) {
    return 'non-entry';
  }

  if (MODELLED_TYPES.has(type)) {
    return 'modelled';
  }

  if (OUT_OF_SCOPE_TYPES.has(type)) {
    return 'out-of-scope';
  }

  return MISSING_KIND_TYPES.has(type) ? 'missing-kind' : undefined;
}

/** A name AoN prints wrongly and the packs spell as the book does, with no edit-distance rule able to say so. */
const AON_TYPOS: ReadonlySet<string> = new Set(['remember thy names', 'shround of provinces']);

/** Names of one word are too common in the packs' text to say an entry holds the action. */
const MIN_EMBEDDED_WORDS = 2;

/** An action row's name without its trailing trait list: "Stitch Wounds (manipulate)" is "Stitch Wounds". */
const TRAIT_SUFFIX = /\s*\([^)]*\)\s*$/u;

/**
 * Whether the packs' text holds the action: an item's activation lives in its entry, and an animal companion's
 * maneuver and support benefit in its species ("Advanced Maneuver: Shred", "Support Benefit: ...").
 */
function isEmbedded(name: string, packText: string): boolean {
  const folded = foldName(name.replace(TRAIT_SUFFIX, ''));

  return (
    (folded.split(' ').length >= MIN_EMBEDDED_WORDS && packText.includes(` ${folded} `)) ||
    packText.includes(` advanced maneuver ${folded} `) ||
    packText.includes(` ${folded} benefit `)
  );
}

/** An action row's name once AoN's `{{template}}` placeholders are dropped: what is left is a trait list or a time. */
function withoutPlaceholders(name: string): string {
  return name.replaceAll(PLACEHOLDER, '').trim();
}

/** The class a row's page type and name give without looking at the packs, if they give one. */
function classifyByName({ type, name }: RemasterCandidate): RemasterClass | undefined {
  if (NON_ENTRY_TYPES.has(type) || (type === 'Action' && TEMPLATE_ACTION.test(name.trim()))) {
    return 'non-entry';
  }

  if (TRACKED_TYPES.has(type)) {
    return 'tracked';
  }

  const typeClass = classifyPageType(type);

  if (typeClass) {
    return typeClass;
  }

  return TABLE_ROW.test(name) || BASELINE_ROWS.has(foldName(name)) ? 'non-entry' : undefined;
}

/**
 * Classifies one row that has no pack entry of its name. `packNames` holds the folded names of the packs' entries
 * (`foldName`), and `packText` the folded text of the packs, padded with one space at each end, for the actions an
 * entry holds. A row is a non-entry when it is page furniture, a price-table row, a baseline row of the equipment
 * tables or a template left in a name; modelled when its AoN page type lives under another kind and out of scope when it is
 * build guidance; an activation when it is an action row named only by its traits or time; a
 * missing kind when its AoN page type has no `ContentKind`; tracked when another item hand-writes it; a variant when
 * it is a precious-material grade, a tiered, runed or reordered form of a pack entry, or a generic magic item; embedded
 * when an entry's text holds the action; and a typo when a pack name is one or two edits away or AoN misprints it.
 */
export function classifyRemasterCandidate(
  { type, name }: RemasterCandidate,
  packNames: ReadonlySet<string>,
  packText = '',
): RemasterClass {
  if (type === 'Action' && ACTIVATION_NAME.test(withoutPlaceholders(name))) {
    return 'activation';
  }

  const byName = classifyByName({ type, name });

  if (byName !== undefined) {
    return byName;
  }

  if (isVariant(name, packNames)) {
    return 'variant';
  }

  if (type === 'Action' && isEmbedded(name, packText)) {
    return 'embedded';
  }

  return AON_TYPOS.has(foldName(name)) || nearTypo(name, packNames) ? 'typo' : 'review';
}
