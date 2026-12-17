/**
 * A prepared entry's spellbook as the spellbook dialog shows it (ADR 0013): whether the player keeps one, the spells in
 * it (or, without one, the spells its slots prepare, which starting a book writes in), and the spells of the entry's
 * list that could be learned. Pure: reads the character and its content.
 */
import { characterGrants, characterSpellcasting, preparedReads, preparedSpellsOf } from '@pioneer/character/domain';
import type { CharacterDocument, SlotContent } from '@pioneer/character/domain';
import { Slug } from '@pioneer/rules/sdk';

export interface SpellbookSpellView {
  readonly id: string;
  readonly name: string;
  /** `cantrip` or the rank it is printed at. */
  readonly rank: string;
  readonly rarity: string;
  /** Prepared in one of the entry's slots now. */
  readonly prepared: boolean;
}

export interface SpellbookView {
  readonly entry: string;
  readonly tradition: string;
  /** Whether the player keeps a book; without one the entry prepares from its whole list. */
  readonly keeps: boolean;
  readonly spells: ReadonlyArray<SpellbookSpellView>;
  /** Spells of the entry's list (its tradition's and those a feature lists for it) not in the book, matching the query. */
  readonly candidates: ReadonlyArray<SpellbookSpellView>;
  /** How many candidates match, of which at most `limit` are listed. */
  readonly candidateCount: number;
}

const LIMIT = 150;

function rankOrder(rank: string): number {
  return rank === 'cantrip' ? 0 : Number(rank);
}

/** The spellbook view of `entry`, or undefined when the character has no prepared entry of that slug. */
export function spellbookView(document: CharacterDocument, slots: SlotContent, entry: string, query = ''): SpellbookView | undefined {
  const parsed = Slug.safeParse(entry);

  if (!parsed.success) {
    return undefined;
  }

  const casting = characterSpellcasting(characterGrants(document, slots)).find((each) => each.slug === parsed.data && String(each.preparation) === 'prepared');

  if (casting === undefined) {
    return undefined;
  }

  const { spells } = preparedReads(document, slots);
  const book = document.build.spellbooks[parsed.data];
  const prepared = new Set(preparedSpellsOf(document, parsed.data).map(String));
  const held = new Set((book ?? [...prepared]).map(String));
  const listed = new Set(casting.listedSpells.map(String));

  const view = (id: string): SpellbookSpellView | undefined => {
    const spell = spells.spell(id as never);

    return spell === undefined
      ? undefined
      : { id, name: String(spell.name), rank: spell.cantrip ? 'cantrip' : String(spell.rank), rarity: String(spell.rarity), prepared: prepared.has(id) };
  };
  const order = (left: SpellbookSpellView, right: SpellbookSpellView): number => rankOrder(left.rank) - rankOrder(right.rank) || left.name.localeCompare(right.name);
  const needle = query.trim().toLowerCase();

  const candidates = spells.spells
    .filter((spell) => !held.has(String(spell.id)) && (spell.traditions.includes(casting.tradition) || listed.has(String(spell.id))))
    .filter((spell) => needle === '' || String(spell.name).toLowerCase().includes(needle))
    .flatMap((spell) => view(String(spell.id)) ?? [])
    .toSorted(order);

  return {
    entry: String(casting.slug),
    tradition: String(casting.tradition),
    keeps: book !== undefined,
    spells: [...held].flatMap((id) => view(id) ?? []).toSorted(order),
    candidates: candidates.slice(0, LIMIT),
    candidateCount: candidates.length,
  };
}
