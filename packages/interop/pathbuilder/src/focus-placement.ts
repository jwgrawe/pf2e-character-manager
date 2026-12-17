import { characterFocus, characterGrants, characterSpellcasting } from '@pioneer/character/domain';
import type { CharacterDocument, CharacterFocus, SlotContent } from '@pioneer/character/domain';
import type { ChoiceSlot } from '@pioneer/rules/grants';
import { RuleElementKey, SlotRank } from '@pioneer/rules/rule-elements';
import { ContentId, isRollOptionStatement } from '@pioneer/rules/sdk';
import type { Predicate } from '@pioneer/rules/sdk';
import { foldName } from '@pioneer/shared/utils';

import { openPicks, picking } from './choice-search';
import type { ChoicePick } from './choice-search';
import { ImportKind, PathbuilderName } from './import-kind';
import type { PathbuilderImport } from './read-pathbuilder-export';
import { SpellGapReason } from './spell-listing';
import type { SpellGap, SpellPicks, SpellPlacementContent } from './spell-listing';

/** Placing so far: the document with the picks made, and the picks. */
interface Placed {
  readonly document: CharacterDocument;
  readonly choices: SpellPicks;
  /** The picks still allowed: one for each spell wanted, so a pick that undoes another cannot go on for ever. */
  readonly passes: number;
  /** The names the export carries, by `foldName`: an option with one of them is the one the export means. */
  readonly exported: ReadonlySet<string>;
}

/** The picks that make the character's focus entries have the focus spells an export lists, and those they still lack. */
export interface FocusPlacement {
  readonly choices: SpellPicks;
  readonly gaps: ReadonlyArray<SpellGap>;
}

/** The character's focus spells and focus pool as the engine reads them from the features that grant them (ADR-0050). */
export function documentFocus(document: CharacterDocument, slots: SlotContent): CharacterFocus {
  return characterFocus(characterSpellcasting(characterGrants(document, slots)), slots.spells, document.level);
}

/** A focus spell Pathbuilder lists for a tradition and attribute: how it is listed, and the rank it is cast at. */
interface Listed {
  readonly tradition: string;
  readonly attribute: string;
  readonly caster: PathbuilderName;
  readonly name: PathbuilderName;
  readonly id: ContentId;
  readonly cantrip: boolean;
  /** The spell by `keyOf`: with the tradition and attribute of the entry it is listed for. */
  readonly key: string;
}

/** The names a list holds, trimmed, without the empty ones. */
function named(names: ReadonlyArray<string>): Array<PathbuilderName> {
  return names.flatMap((name) => (name.trim() === '' ? [] : [PathbuilderName.parse(name.trim())]));
}

/** The focus cantrips and focus spells Pathbuilder lists that matched content. */
function listed(value: PathbuilderImport, content: SpellPlacementContent): Array<Listed> {
  return Object.entries(value.reported.focus).flatMap(([tradition, byAttribute]) =>
    Object.entries(byAttribute).flatMap(([attribute, listing]) => {
      const caster = PathbuilderName.parse(`${tradition} ${attribute} focus`);

      const lists = [
        { cantrip: true, names: named(listing.focusCantrips) },
        { cantrip: false, names: named(listing.focusSpells) },
      ];

      return lists.flatMap(({ cantrip, names }) =>
        names.flatMap((name): Array<Listed> => {
          const match = content.lookup.resolve(ImportKind.Spell, name);

          return match === undefined
            ? []
            : [
                {
                  tradition,
                  attribute,
                  caster,
                  name,
                  id: ContentId.parse(match.id),
                  cantrip,
                  key: keyOf(tradition, attribute, ContentId.parse(match.id)),
                },
              ];
        }),
      );
    }),
  );
}

/** What names the focus entries of a tradition and attribute. */
function homeOf(tradition: string, attribute: string): string {
  return `${tradition}|${attribute}`;
}

/** What names a focus spell with the tradition and attribute of the entry that has it. */
function keyOf(tradition: string, attribute: string, id: ContentId): string {
  return `${tradition}|${attribute}|${id}`;
}

/** The choice flag of the primary apparition: an animist casts the vessel spell of that one only (ADR-0092). */
const PRIMARY_APPARITION = 'apparition-primary';

/** Whether every way `statements` holds needs a roll option of the primary apparition: a bare option, or one inside an `and`. */
function needsPrimary(statements: Predicate): boolean {
  return statements.some((statement) => {
    if (isRollOptionStatement(statement)) {
      return statement.startsWith(`${PRIMARY_APPARITION}:`);
    }

    return 'and' in statement && needsPrimary(statement.and);
  });
}

/**
 * The focus spells the character's features name for the primary apparition alone. Pathbuilder lists the vessel spell of
 * every attuned apparition, but only the primary's can be cast (War of Immortals, Apparition Attunement), so the others
 * are expected to be missing and are no gap.
 */
function primaryOnly(document: CharacterDocument, content: SpellPlacementContent): Set<ContentId> {
  return new Set(
    characterGrants(document, content.slots).items.flatMap(({ entry }) =>
      entry.rules.flatMap((rule) =>
        rule.key === RuleElementKey.FocusSpells && needsPrimary(rule.predicate ?? []) ? rule.spells : [],
      ),
    ),
  );
}

/** The focus spells the character has, by `keyOf`. */
function held(document: CharacterDocument, content: SpellPlacementContent): Set<string> {
  return new Set(
    documentFocus(document, content.slots).entries.flatMap(({ entry, spells }) =>
      spells.map(({ id }) => keyOf(entry.tradition, entry.attribute, id)),
    ),
  );
}

/** How far down the features a feature grants a focus spell may sit: a class feature grants a mystery that holds them. */
const GRANT_DEPTH = 3;

/**
 * Whether the entry carries `FocusSpells` elements, or grants an entry that does, a few grants down: its choices may
 * answer for a focus spell, and the choices of an unrelated entry do not.
 */
function givesFocus(content: SpellPlacementContent, id: ContentId, depth: number = GRANT_DEPTH): boolean {
  const rules = content.slots.lookup.entry(id)?.rules ?? [];

  return (
    depth >= 0 &&
    rules.some((rule) => {
      if (rule.key === RuleElementKey.FocusSpells) {
        return true;
      }

      const granted = rule.key === RuleElementKey.GrantItem ? ContentId.safeParse(rule.item) : undefined;

      return granted?.success === true && givesFocus(content, granted.data, depth - 1);
    })
  );
}

/** Whether the choice sits in an entry that gives focus spells, or one of its options is an entry that does. */
function answersFocus(content: SpellPlacementContent, slot: ChoiceSlot): boolean {
  return (
    givesFocus(content, slot.origin.entry) ||
    slot.options.some((option) => {
      const offered = ContentId.safeParse(option.value);

      return offered.success && givesFocus(content, offered.data, GRANT_DEPTH - 1);
    })
  );
}

/** An option that is an entry itself only helps when that entry gives focus spells: a pick of any other entry does not. */
function mayGiveFocus(content: SpellPlacementContent, [, value]: ChoicePick): boolean {
  const offered = ContentId.safeParse(value);

  return !offered.success || givesFocus(content, offered.data, GRANT_DEPTH - 1);
}

/**
 * Whether the entry itself carries a `FocusSpells` element for one of `spells`, or grants an entry that does, a few
 * grants down: the spell is the entry's own (a patron's hex cantrip, an order's order spell), not one another feature
 * gives once the entry opens a focus entry of its tradition.
 */
function bringsSpell(
  content: SpellPlacementContent,
  id: ContentId,
  spells: ReadonlySet<ContentId>,
  depth: number = GRANT_DEPTH - 1,
): boolean {
  const rules = content.slots.lookup.entry(id)?.rules ?? [];

  return (
    depth >= 0 &&
    rules.some((rule) => {
      if (rule.key === RuleElementKey.FocusSpells) {
        return rule.spells.some((spell) => spells.has(ContentId.parse(spell)));
      }

      const granted = rule.key === RuleElementKey.GrantItem ? ContentId.safeParse(rule.item) : undefined;

      return granted?.success === true && bringsSpell(content, granted.data, spells, depth - 1);
    })
  );
}

/**
 * Whether a pick the export doesn't name is still the one it means: an option that isn't an entry is predicated on by
 * the spells it gives, and an entry must bring one of the spells itself. An entry that only opens a focus entry, so that
 * a spell another feature gives lands in it, is a guess: a witch's patron the content lacks would be replaced by any
 * loaded patron of the same tradition, which holds the generic hexes (Patron's Puppet) but is the wrong patron.
 */
function identified(content: SpellPlacementContent, [, value]: ChoicePick, spells: ReadonlySet<ContentId>): boolean {
  const offered = ContentId.safeParse(value);

  return !offered.success || bringsSpell(content, offered.data, spells);
}

/** The label of the option a pick answers with, among the document's open choices. */
function labelOf(open: ReadonlyArray<ChoiceSlot>, [key, value]: ChoicePick): string | undefined {
  return open.find((slot) => slot.key === key)?.options.find((option) => option.value === value)?.label;
}

/**
 * The open choice option that gives the character one of the `left` spells, if any does: the one the export names
 * (Cultivation Order is a variant of Leaf Order and gives the same order spell), else the first that brings one of the
 * spells itself. An option is never picked as the nearest match for one the content lacks: that choice stays open, and
 * the spells it would give are reported as gaps.
 */
function helpful(placed: Placed, content: SpellPlacementContent, left: ReadonlyArray<Listed>): ChoicePick | undefined {
  const { document, exported } = placed;

  const helping = openPicks(document, content, (slot) => answersFocus(content, slot)).flatMap((pick) => {
    if (!mayGiveFocus(content, pick)) {
      return [];
    }

    const have = held(picking(document, pick), content);
    const gained = new Set(left.filter((spell) => have.has(spell.key)).map((spell) => spell.id));

    return gained.size === 0 ? [] : [{ pick, gained }];
  });

  const { open } = characterGrants(document, content.slots);

  const meant = helping.find(({ pick }) => {
    const label = labelOf(open, pick);

    return label !== undefined && exported.has(foldName(label));
  });

  return (meant ?? helping.find(({ pick, gained }) => identified(content, pick, gained)))?.pick;
}

/** The picks that give the wanted spells, one choice at a time: each makes the character hold one more of them. */
function pickChoices(placed: Placed, content: SpellPlacementContent, wanted: ReadonlyArray<Listed>): Placed {
  const have = held(placed.document, content);
  const left = wanted.filter((spell) => !have.has(spell.key));
  const pick = left.length === 0 || placed.passes === 0 ? undefined : helpful(placed, content, left);

  if (pick === undefined) {
    return placed;
  }

  const [slot, value] = pick;

  return pickChoices(
    {
      ...placed,
      document: picking(placed.document, pick),
      choices: { ...placed.choices, [slot]: value },
      passes: placed.passes - 1,
    },
    content,
    wanted,
  );
}

/** The wanted spells the character still lacks, with why. */
function lacking(
  document: CharacterDocument,
  content: SpellPlacementContent,
  wanted: ReadonlyArray<Listed>,
): Array<SpellGap> {
  const have = held(document, content);
  const { rank, entries } = documentFocus(document, content.slots);
  const homes = new Set(entries.map(({ entry }) => homeOf(entry.tradition, entry.attribute)));
  const expected = primaryOnly(document, content);

  return wanted.flatMap((spell): Array<SpellGap> =>
    have.has(spell.key) || (expected.has(spell.id) && homes.has(homeOf(spell.tradition, spell.attribute)))
      ? []
      : [
          {
            caster: spell.caster,
            rank: spell.cantrip ? SlotRank.Cantrip : rank,
            name: spell.name,
            reason: homes.has(homeOf(spell.tradition, spell.attribute))
              ? SpellGapReason.NotGranted
              : SpellGapReason.NoEntry,
          },
        ],
  );
}

/** Pathbuilder's "Domain: Sun" special names the domain a cleric's choice answers with: Sun. */
const DOMAIN_SPECIAL = /^domain:\s*(.+)$/iu;

/** The names an exported name answers a choice with, folded: itself, and the domain a "Domain: X" special names. */
function exportedNames(name: string): Array<string> {
  const domain = DOMAIN_SPECIAL.exec(name)?.[1];

  return domain === undefined ? [foldName(name)] : [foldName(name), foldName(domain)];
}

/**
 * Pathbuilder's focus spells and focus cantrips on the character (ADR-0050). They come from the features that grant them,
 * so nothing is placed in a slot; what can be set is a feature's own choice (a mystery, a devotion spell, a domain),
 * picked as the option that gives the spell. A listed spell no choice gives is a gap: the character has no focus entry of
 * its tradition and attribute (`no-entry`), or the entry does not have it (`not-granted`), except the vessel spell of an
 * apparition that is not the primary, which cannot be cast. A cantrip is listed as one, any other focus spell at the rank
 * every focus spell is cast at.
 */
export function placeFocus(
  document: CharacterDocument,
  content: SpellPlacementContent,
  value: PathbuilderImport,
): FocusPlacement {
  const wanted = listed(value, content);
  const exported = new Set(value.names.flatMap((each) => exportedNames(each.name)));
  const placed = pickChoices({ document, choices: {}, passes: wanted.length, exported }, content, wanted);

  return { choices: placed.choices, gaps: lacking(placed.document, content, wanted) };
}
