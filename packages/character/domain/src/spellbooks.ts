import { ContentId, Slug, uniqueItems } from '@pioneer/rules/sdk';
import type { ValueOf } from '@pioneer/shared/kernel';
import * as z from 'zod';

import type { CharacterDocument } from './character-document';
import type { CharacterPatch, CharacterPatchField } from './character-patch';

/** The most spells one spellbook lists. */
export const SPELLBOOK_MAX = 500;

/** The spells one entry's spellbook holds, each once, in the order they were learned. */
export const SpellbookSpells = z.array(ContentId).max(SPELLBOOK_MAX).readonly().check(uniqueItems);

export type SpellbookSpells = z.infer<typeof SpellbookSpells>;

/**
 * The spellbooks the player keeps, by spellcasting entry (`wizard`, `magus`): ADR 0013. An entry with a book prepares
 * its own slots only from it (and from the spells a feature lists for it, which go in the book by themselves); an
 * entry with none prepares from its whole tradition's list, as Pioneer always did (ADR-0044), so keeping a book is the
 * player's choice and a character from before it reads as it did.
 */
export const SpellbooksSchema = z.record(Slug, SpellbookSpells);

export type Spellbooks = z.infer<typeof SpellbooksSchema>;

/** The edits of the build's spellbooks. */
export const SpellbookPatchField = {
  /** Start keeping a spellbook for an entry, holding the spells its slots have prepared now. */
  StartSpellbook: 'startSpellbook',
  /** Stop keeping one: the entry prepares from its whole list again. */
  StopSpellbook: 'stopSpellbook',
  /** A spell written in the book (learned, copied or bought); starts the book when there is none. */
  LearnSpell: 'learnSpell',
  /** A spell taken out of the book; a prepared pick of it stays, flagged. */
  ForgetSpell: 'forgetSpell',
} as const;

export const SpellbookPatchSchemas = [
  z.object({ field: z.literal(SpellbookPatchField.StartSpellbook), entry: Slug }),
  z.object({ field: z.literal(SpellbookPatchField.StopSpellbook), entry: Slug }),
  z.object({ field: z.literal(SpellbookPatchField.LearnSpell), entry: Slug, spell: ContentId }),
  z.object({ field: z.literal(SpellbookPatchField.ForgetSpell), entry: Slug, spell: ContentId }),
] as const;

export type SpellbookPatch = Extract<CharacterPatch, { readonly field: ValueOf<typeof SpellbookPatchField> }>;

const FIELDS: ReadonlySet<CharacterPatchField> = new Set<CharacterPatchField>(Object.values(SpellbookPatchField));

export function isSpellbookPatch(patch: CharacterPatch): patch is SpellbookPatch {
  return FIELDS.has(patch.field);
}

/** Why a spellbook edit is refused (beyond what the service checks against content: the spell and the entry). */
export const SpellbookProblem = {
  /** The entry keeps no spellbook. */
  NoBook: 'no-book',
  /** The entry already keeps one. */
  HasBook: 'has-book',
  /** The spell is already in the book. */
  Known: 'known',
  /** The spell isn't in the book. */
  NotKnown: 'not-known',
  /** The book holds the most spells it can. */
  Full: 'full',
} as const;

export type SpellbookProblem = ValueOf<typeof SpellbookProblem>;

/** Every prepared slot's key starts so (`prepared-spells.ts`). */
const PREPARED_PREFIX = 'prepared:';

/** The spells the build has prepared in an entry's slots, its pools' too, each once, in slot order. */
export function preparedSpellsOf(document: CharacterDocument, entry: Slug): SpellbookSpells {
  const prefix = `${PREPARED_PREFIX}${entry}:`;
  const spells = Object.entries(document.build.choices).flatMap(([slot, value]) => (slot.startsWith(prefix) ? [ContentId.parse(value)] : []));

  return [...new Set(spells)].slice(0, SPELLBOOK_MAX);
}

/** Why `patch` can't be made to `document`'s spellbooks, or undefined when it can. */
export function spellbookProblem(document: CharacterDocument, patch: SpellbookPatch): SpellbookProblem | undefined {
  const book = document.build.spellbooks[patch.entry];

  switch (patch.field) {
    case SpellbookPatchField.StartSpellbook: {
      return book === undefined ? undefined : SpellbookProblem.HasBook;
    }

    case SpellbookPatchField.StopSpellbook: {
      return book === undefined ? SpellbookProblem.NoBook : undefined;
    }

    case SpellbookPatchField.LearnSpell: {
      if (book?.includes(patch.spell) === true) {
        return SpellbookProblem.Known;
      }

      const size = book?.length ?? preparedSpellsOf(document, patch.entry).length;

      return size >= SPELLBOOK_MAX ? SpellbookProblem.Full : undefined;
    }

    case SpellbookPatchField.ForgetSpell: {
      if (book === undefined) {
        return SpellbookProblem.NoBook;
      }

      return book.includes(patch.spell) ? undefined : SpellbookProblem.NotKnown;
    }

    default: {
      return patch satisfies never;
    }
  }
}

/** `document` with its spellbook for `entry` set to `spells`, or dropped when undefined. */
function withBook(document: CharacterDocument, entry: Slug, spells: SpellbookSpells | undefined): CharacterDocument {
  const { [entry]: _old, ...others } = document.build.spellbooks;
  const spellbooks = spells === undefined ? others : { ...others, [entry]: spells };

  return { ...document, build: { ...document.build, spellbooks } };
}

/** The document with the spellbook edit made; a refused one is a caller's bug and throws. */
export function withSpellbookEdit(document: CharacterDocument, patch: SpellbookPatch): CharacterDocument {
  const problem = spellbookProblem(document, patch);

  if (problem !== undefined) {
    throw new TypeError(`Refused spellbook edit: ${problem}`);
  }

  const book = document.build.spellbooks[patch.entry] ?? preparedSpellsOf(document, patch.entry);

  switch (patch.field) {
    case SpellbookPatchField.StartSpellbook: {
      return withBook(document, patch.entry, book);
    }

    case SpellbookPatchField.StopSpellbook: {
      return withBook(document, patch.entry, undefined);
    }

    case SpellbookPatchField.LearnSpell: {
      return withBook(document, patch.entry, book.includes(patch.spell) ? book : [...book, patch.spell]);
    }

    case SpellbookPatchField.ForgetSpell: {
      return withBook(
        document,
        patch.entry,
        book.filter((spell) => spell !== patch.spell),
      );
    }

    default: {
      return patch satisfies never;
    }
  }
}
