import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import { ContentKind, Level, slugName, Trait } from '@pioneer/rules/sdk';
import type { ContentId, EntrySlug, Selector, Slug } from '@pioneer/rules/sdk';

import type { CharacterDocument } from './character-document';
import { prerequisiteReads } from './feat-slots';
import type { SlotContent } from './slot-offer';

/** A feat a roll can be made with: the slug the roll option `spellshape:<slug>` or `finisher:<kind>` carries, and its entry. */
export interface RollFeat {
  readonly slug: Slug;
  readonly id: ContentId;
}

/** The feats a roll offers to apply: the ones a cast applies and the finishers a Strike is made as. */
export interface RollFeats {
  readonly castFeats: ReadonlyArray<RollFeat>;
  readonly finishers: ReadonlyArray<RollFeat>;
}

/** No feat to choose. */
export const NO_ROLL_FEATS: RollFeats = { castFeats: [], finishers: [] };

const CAST_TRAIT = Trait.parse('spellshape');
const FINISHER_TRAIT = Trait.parse('finisher');
const SPELL_ATTACK = 'spell-attack:';
const STRIKE = 'strike:';

/** A feat that bears the trait: what the roll offers, and the entry slug the character's facts name it by. */
interface Candidate extends RollFeat {
  readonly entry: EntrySlug;
}

interface Candidates {
  readonly castFeats: ReadonlyArray<Candidate>;
  readonly finishers: ReadonlyArray<Candidate>;
}

/** The registry's feats that bear the traits, read once per registry. */
const CANDIDATES = new WeakMap<ContentRegistry, Candidates>();

function candidatesOf(registry: ContentRegistry): Candidates {
  const known = CANDIDATES.get(registry);

  if (known !== undefined) {
    return known;
  }

  const bearing = (trait: Trait): ReadonlyArray<Candidate> =>
    registry.packs
      .flatMap((pack) => pack.otherEntries)
      .flatMap((entry) =>
        entry.kind === ContentKind.Feat && entry.traits.some((each) => each === trait)
          ? [{ slug: slugName(entry.slug), id: entry.id, entry: entry.slug }]
          : [],
      );

  const read = { castFeats: bearing(CAST_TRAIT), finishers: bearing(FINISHER_TRAIT) };
  CANDIDATES.set(registry, read);

  return read;
}

/** Whether rolling a selector is a cast (a spell attack) or a Strike, the two rolls that take a feat to apply. */
export const RollKind = { Spell: 'spell', Strike: 'strike', Other: 'other' } as const;

export type RollKind = (typeof RollKind)[keyof typeof RollKind];

export function rollKindOf(selector: Selector): RollKind {
  if (selector.startsWith(SPELL_ATTACK)) {
    return RollKind.Spell;
  }

  return selector.startsWith(STRIKE) ? RollKind.Strike : RollKind.Other;
}

/**
 * The spellshape and finisher feats the character holds, as the roll of `selector` offers them: spellshapes to a
 * cast, finishers to a Strike, nothing to any other roll.
 */
export function heldRollFeats(
  document: CharacterDocument,
  { registry, slots }: { readonly registry: ContentRegistry; readonly slots: SlotContent },
  selector: Selector,
): RollFeats {
  const kind = rollKindOf(selector);

  if (kind === RollKind.Other) {
    return NO_ROLL_FEATS;
  }

  const candidates = candidatesOf(registry);
  const facts = prerequisiteReads(document, slots).factsAt(Level.parse(document.level));

  const held = (feats: ReadonlyArray<Candidate>): ReadonlyArray<RollFeat> =>
    feats.flatMap(({ entry, slug, id }) => (facts.has(entry) ? [{ slug, id }] : []));

  return kind === RollKind.Spell
    ? { castFeats: held(candidates.castFeats), finishers: [] }
    : { castFeats: [], finishers: held(candidates.finishers) };
}
