import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { contentId, EntrySlug, PackId } from '@pioneer/rules/sdk';
import { present } from '@pioneer/shared/kernel';

import type { Fields } from './translate-choice-reads';

/** The pieces a focus plan is built from (ADR-0050): focus entries, the plan's element types, and a choice of spells. */

export interface FocusEntryFields {
  readonly slug: string;
  readonly tradition: string;
  readonly attribute: string;
}

/** A focus entry: where its focus spells' spell attack and DC come from. */
export function focusEntry(fields: FocusEntryFields): Fields {
  return { key: RuleElementKey.SpellcastingEntry, ...fields, preparation: 'focus' };
}

export const BARD = 'bard-focus';
export const CLERIC = 'cleric-focus';
export const DRUID = 'druid-focus';
export const BEASTMASTER = 'beastmaster-focus';
export const ORACLE = 'oracle-focus';
export const RANGER = 'ranger-focus';
export const WITCH = 'witch-focus';
export const SORCERER = 'sorcerer-focus';
export const WIZARD = 'wizard-focus';

export const BARD_ENTRY = focusEntry({ slug: BARD, tradition: 'occult', attribute: 'cha' });
export const CLERIC_ENTRY = focusEntry({ slug: CLERIC, tradition: 'divine', attribute: 'wis' });
export const DRUID_ENTRY = focusEntry({ slug: DRUID, tradition: 'primal', attribute: 'wis' });
export const RANGER_ENTRY = focusEntry({ slug: RANGER, tradition: 'primal', attribute: 'wis' });
export const ORACLE_ENTRY = focusEntry({ slug: ORACLE, tradition: 'divine', attribute: 'cha' });
export const BEASTMASTER_ENTRY = focusEntry({ slug: BEASTMASTER, tradition: 'primal', attribute: 'cha' });

export const WIZARD_ENTRY = focusEntry({ slug: WIZARD, tradition: 'arcane', attribute: 'int' });

/** A focus spells element's entry, its spells by slug, and the predicate it holds on, if any. */
export interface Grant {
  readonly entry: string;
  readonly spells: ReadonlyArray<string>;
  readonly predicate?: ReadonlyArray<unknown>;
}

/** An element that names entries of the pack being imported by id. */
export type Named = (pack: PackId) => object;

/** The rule elements of one entry, before its spells are named in the pack being imported. */
export type Planned = ReadonlyArray<object | Grant | Named>;

export function isNamed(element: Planned[number]): element is Named {
  return typeof element === 'function';
}

export function isGrant(element: Planned[number]): element is Grant {
  return 'spells' in element && !('key' in element);
}

/** A spell's id: `<slug>` in `pack`, or `<book>/<slug>` for a spell another book prints. */
export function spellId(pack: PackId, spell: string): string {
  const [book, slug] = spell.includes('/') ? spell.split('/') : [pack, spell];

  return contentId(PackId.parse(book), EntrySlug.parse(`spell:${slug}`));
}

export function focusSpells(pack: PackId, { entry, spells, predicate }: Grant): Fields {
  return {
    key: RuleElementKey.FocusSpells,
    entry,
    spells: spells.map((spell) => spellId(pack, spell)),
    ...present({ predicate }),
  };
}

/** One option of a choice that grants a focus spell: its value, its label, and the spells it grants. */
interface FocusOption {
  readonly value: string;
  readonly label: string;
  readonly spells: ReadonlyArray<string>;
  readonly predicate?: ReadonlyArray<unknown>;
}

/** A choice of focus spells: the flag its pick is stored under, its prompt, the focus entry, and its options. */
export interface FocusChoice {
  readonly flag: string;
  readonly prompt: string;
  readonly entry: string;
  readonly options: ReadonlyArray<FocusOption>;
}

/**
 * A `ChoiceSet` under `flag` whose pick becomes the roll option `<flag>:<value>`, and a focus spells element per
 * option, holding while it is picked: an Initiate Warden's warden spell, a domain.
 */
export function focusChoice({ flag, prompt, entry, options }: FocusChoice): Planned {
  return [
    {
      key: RuleElementKey.ChoiceSet,
      flag,
      rollOption: flag,
      prompt,
      choices: options.map(({ value, label, predicate }) => ({
        value,
        label,
        ...present({ predicate }),
      })),
    },
    ...options.map(({ value, spells }): Grant => ({ entry, spells, predicate: [`${flag}:${value}`] })),
  ];
}
