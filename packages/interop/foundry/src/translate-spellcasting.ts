import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { present } from '@pioneer/shared/kernel';

import { addRule, KindDataGapReason, report } from './kind-data-gaps';
import type { KindInput } from './kind-data-gaps';
import type { Fields } from './translate-choice-reads';
import { focusSpellRules } from './translate-focus-spells';
import { innateSpellRules } from './translate-innate-spells';
import { poolSpellRules } from './translate-pool-spells';
import { repertoireSpellRules } from './translate-repertoire-spells';
import { SPELL_SLOTS } from './translate-spell-slots';

/**
 * The spellcasting entries and spellcasting rank raises of Player Core's class features and feats. Foundry has no rule
 * element for either: a spellcasting entry is an item the player adds by hand, and its rank is the actor's. The
 * importer adds them by entry slug (ADR-0040), as it names a class's subclass tag; a later book's casters are added
 * with its import, or by hand in the pack (ADR-0031).
 */

interface EntryFields {
  readonly slug: string;
  readonly tradition: string;
  readonly attribute: string;
  readonly preparation: string;
}

const RANK_SELECTOR = 'spellcasting';

function entry(fields: EntryFields): Fields {
  return { key: RuleElementKey.SpellcastingEntry, ...fields };
}

/** Raises the character's one spellcasting rank, which every entry's spell attack and DC read. */
function raise(rank: string, predicate?: ReadonlyArray<unknown>): Fields {
  return {
    key: RuleElementKey.Proficiency,
    selector: RANK_SELECTOR,
    rank,
    ...present({ predicate }),
  };
}

/**
 * A class's entry, raised to expert, master and legendary by the Expert, Master and Legendary Spellcaster class
 * features, which every Player Core caster but the cleric shares and gets at 7th, 15th and 19th level.
 */
function classEntry(fields: EntryFields): ReadonlyArray<object> {
  return [
    entry(fields),
    raise('expert', ['feature:expert-spellcaster']),
    raise('master', ['feature:master-spellcaster']),
    raise('legendary', ['feature:legendary-spellcaster']),
  ];
}

/** A witch's entry: the patron's tradition, read with Intelligence and prepared. */
function patron(tradition: string): ReadonlyArray<object> {
  return classEntry({ slug: 'witch', tradition, attribute: 'int', preparation: 'prepared' });
}

const DIVINE = 'divine';

/** Holds for a cleric of `doctrine` from `level` on. */
function doctrineFrom(doctrine: string, level: number): Fields {
  return { and: [`feature:${doctrine}`, { gte: ['self:level', level] }] };
}

const CLOISTERED = 'cloistered-cleric';
const WARPRIEST = 'warpriest';
const SEVENTH = 7;
const ELEVENTH = 11;
const FIFTEENTH = 15;
const NINETEENTH = 19;

/**
 * A cleric's entry, raised with its doctrine: a cloistered cleric's at 7th, 15th and 19th level, a warpriest's at 11th
 * and 19th. The doctrine's Third to Final Doctrine features say so, but nothing grants them: Foundry's generic doctrine
 * features grant them by a lookup the importer does not translate, so the raises read the doctrine and the level.
 */
const CLERIC: ReadonlyArray<object> = [
  entry({ slug: 'cleric', tradition: DIVINE, attribute: 'wis', preparation: 'prepared' }),
  raise('expert', [{ or: [doctrineFrom(CLOISTERED, SEVENTH), doctrineFrom(WARPRIEST, ELEVENTH)] }]),
  raise('master', [{ or: [doctrineFrom(CLOISTERED, FIFTEENTH), doctrineFrom(WARPRIEST, NINETEENTH)] }]),
  raise('legendary', [doctrineFrom(CLOISTERED, NINETEENTH)]),
];

/** The rule elements each entry gains, by its entry slug. */
const SPELLCASTING: ReadonlyMap<string, ReadonlyArray<object>> = new Map([
  [
    'class-feature:bard-spellcasting',
    classEntry({ slug: 'bard', tradition: 'occult', attribute: 'cha', preparation: 'spontaneous' }),
  ],
  [
    'class-feature:druid-spellcasting',
    classEntry({ slug: 'druid', tradition: 'primal', attribute: 'wis', preparation: 'prepared' }),
  ],
  [
    'class-feature:wizard-spellcasting',
    classEntry({ slug: 'wizard', tradition: 'arcane', attribute: 'int', preparation: 'prepared' }),
  ],
  ['class-feature:cleric-spellcasting', CLERIC],
  // Sorcerer and oracle: the bloodline gives the sorcerer's entry, its tradition being the bloodline's (ADR-0062).
  [
    'class-feature:oracle-spellcasting',
    classEntry({ slug: 'oracle', tradition: DIVINE, attribute: 'cha', preparation: 'spontaneous' }),
  ],
  // Signature Spells is shared by every spontaneous class (ADR-0047): the bard, and the oracle and sorcerer of Player
  // Core 2. A later book's spontaneous casters add their entry here with its import.
  [
    'class-feature:signature-spells',
    ['bard', 'oracle', 'sorcerer'].map((caster) => ({ key: RuleElementKey.SignatureSpells, entry: caster })),
  ],
  // Witch Spellcasting names no tradition: the patron the witch picks does.
  ['class-feature:faiths-flamekeeper', patron(DIVINE)],
  ['class-feature:silence-in-snow', patron('primal')],
  ['class-feature:spinner-of-threads', patron('occult')],
  ['class-feature:starless-shadow', patron('occult')],
  ['class-feature:the-inscribed-one', patron('arcane')],
  ['class-feature:the-resentment', patron('occult')],
  ['class-feature:wilding-steward', patron('primal')],
  // A multiclass dedication casts like its class; the archetype's Expert and Master Spellcasting feats raise its rank.
  [
    'feat:bard-dedication',
    [entry({ slug: 'bard', tradition: 'occult', attribute: 'cha', preparation: 'spontaneous' })],
  ],
  ['feat:expert-bard-spellcasting', [raise('expert')]],
  ['feat:master-bard-spellcasting', [raise('master')]],
  ['feat:cleric-dedication', [entry({ slug: 'cleric', tradition: DIVINE, attribute: 'wis', preparation: 'prepared' })]],
  ['feat:expert-cleric-spellcasting', [raise('expert')]],
  ['feat:master-cleric-spellcasting', [raise('master')]],
  ['feat:druid-dedication', [entry({ slug: 'druid', tradition: 'primal', attribute: 'wis', preparation: 'prepared' })]],
  ['feat:expert-druid-spellcasting', [raise('expert')]],
  ['feat:master-druid-spellcasting', [raise('master')]],
  [
    'feat:wizard-dedication',
    [entry({ slug: 'wizard', tradition: 'arcane', attribute: 'int', preparation: 'prepared' })],
  ],
  ['feat:expert-wizard-spellcasting', [raise('expert')]],
  ['feat:master-wizard-spellcasting', [raise('master')]],
]);

/**
 * Casters whose tradition Foundry does not record: a witch dedication's is its patron's, which Foundry leaves to the
 * player. Reported, so the gap shows in the import's backlog.
 */
const UNKNOWN_TRADITION: ReadonlySet<string> = new Set([
  'feat:witch-dedication',
  'feat:expert-witch-spellcasting',
  'feat:master-witch-spellcasting',
]);

const FIELD = 'spellcasting';

/**
 * Adds the spellcasting entry, rank raises, spell slots, pool spells, focus spells and innate spells the entry gains, if any, to its
 * rules.
 */
export function spellcastingRules(input: KindInput): void {
  const { slug, pack } = input.envelope;

  const elements = [
    ...(SPELLCASTING.get(slug) ?? []),
    ...(SPELL_SLOTS.get(slug) ?? []),
    ...poolSpellRules(slug, pack),
    ...focusSpellRules(slug, pack),
    ...innateSpellRules(slug),
    ...repertoireSpellRules(input),
  ];

  for (const element of elements) {
    addRule(input, FIELD, element);
  }

  if (UNKNOWN_TRADITION.has(slug)) {
    report(input.log, { reason: KindDataGapReason.UnmappedValue, field: FIELD, raw: slug });
  }
}
