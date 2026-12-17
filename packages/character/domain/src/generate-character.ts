// oxlint-disable import/max-dependencies -- the rule elements now import from their own library beside the sdk, one more module than before the split
import { RuleElementKey } from '@pioneer/rules/rule-elements';
import type { ChoiceValue } from '@pioneer/rules/rule-elements';
import { ContentId } from '@pioneer/rules/sdk';
import type { SlotKey } from '@pioneer/rules/sdk';
import type { Temporal } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { weighCandidates } from './candidate-weights';
import type { Character } from './character';
import { CharacterLevel } from './character-fields';
import { CharacterPatchField } from './character-patch';
import { SlotStatus, SlotSubjectKind } from './character-slot';
import type { CharacterSlot } from './character-slot';
import { characterSlots } from './character-slot-status';
import { DEITY_SLOT, needsDeity } from './character-slots';
import { characterGrants } from './class-build';
import { fitsTheme, generateGear } from './generate-gear';
import type { GenerationTheme } from './generation-theme';
import type { ItemContent, ItemEntry } from './inventory-content';
import type { RuneContent } from './item-runes';
import { seededPicks } from './pick-source';
import type { PickSource, Seed } from './pick-source';
import { shuffle, weightedShuffle } from './picks';
import { SKILL_PREFIX } from './skill-content';
import { slotCandidates } from './slot-candidates';
import { slotRefusal } from './slot-offer';
import type { SlotContent, SlotPick } from './slot-offer';
import type { TreasureByLevel } from './treasure-by-level';

/** The generic Lore's selector; each named Lore's starts with it and a colon (`skill:lore:sailing`). */
const LORE = `${SKILL_PREFIX}lore`;

/** What `generateCharacter` is asked for: the character to start from, how far to take it, and what to read. */
export interface GenerateInput {
  /** The character to fill: its own picks stay, so a started build (a chosen ancestry, say) is kept. */
  readonly start: Character;
  readonly seed: Seed;
  readonly level: CharacterLevel;
  readonly content: SlotContent;
  /** The items on sale: when given, the character is outfitted for its level once its slots are filled (`generateGear`). */
  /** Weights for what the picks raise or use: the favoured ones are picked more often. Absent, every pick is as likely. */
  readonly theme?: GenerationTheme | undefined;
  /** Picks to keep: each slot is filled with its selection when it opens, and only the others are drawn. */
  readonly locks?: ReadonlyArray<SlotPick> | undefined;
  readonly items?: ItemContent | undefined;
  /** What a character of each level may own; the core rules' by default. */
  readonly treasure?: TreasureByLevel | undefined;
  /** The runes on sale, for a weapon theme's weapon to be etched with. */
  readonly runes?: RuneContent | undefined;
  readonly now: Temporal.Instant;
}

/** A generated character, and the slots left open because nothing the slot offers could be picked. */
export interface Generated {
  readonly character: Character;
  readonly unfilled: ReadonlyArray<SlotKey>;
  /** The locks that could not be kept: their slot never opened, or the pick is not one it offers. */
  readonly unmet: ReadonlyArray<SlotKey>;
}

/** A slot with nothing picked. */
type OpenSlot = Extract<CharacterSlot, { status: typeof SlotStatus.Open }>;

function isOpen(slot: CharacterSlot): slot is OpenSlot {
  return slot.status === SlotStatus.Open;
}

/** How many dead ends a search may still back out of. */
const Backtracks = z.int().nonnegative().brand<'Backtracks'>();

type Backtracks = z.infer<typeof Backtracks>;

/**
 * Most dead ends the strict search backs out of before giving up on filling every slot. A build that can be filled
 * needs a handful; a slot no pick can satisfy (its grants undo its own offer) would otherwise be searched whole.
 */
const BACKTRACKS_MAX = Backtracks.parse(150);

/** What a search reads and draws with, and what it may spend. */
interface Search {
  readonly content: SlotContent;
  readonly source: PickSource;
  readonly now: Temporal.Instant;
  readonly target: CharacterLevel;
  /** The theme the picks are weighed by; undefined for none. */
  readonly theme: GenerationTheme | undefined;
  /** The weapons on sale that fit the theme's weapon. */
  readonly fitting: ReadonlyArray<ItemEntry>;
  /** The picks to keep, by slot: such a slot offers only its pick, and a build that cannot take it is backed out of. */
  readonly locks: ReadonlyMap<SlotKey, ChoiceValue>;
  /** Whether a slot whose every pick leads to a dead end is left open, rather than backed out of. */
  readonly lenient: boolean;
  /** Dead ends still to back out of; undefined for no limit. */
  left: Backtracks | undefined;
}

/** Where a search stands: the character so far, and the slots it left open because nothing could be picked for them. */
interface Node {
  readonly character: Character;
  readonly skipped: ReadonlyArray<SlotKey>;
}

/** Whether a character holds a pick its slot reads as invalid: a later pick can undo what an earlier one allowed. */
function hasInvalid(slots: ReadonlyArray<CharacterSlot>): boolean {
  return slots.some((slot) => slot.status === SlotStatus.Invalid);
}

/** `node` without `slot`, which stays open. */
function leave(node: Node, slot: OpenSlot, search: Search): Generated | undefined {
  return extend({ ...node, skipped: [...node.skipped, slot.key] }, search);
}

/**
 * Levels `node` up from where it stands to the target, picking each open slot at random as it opens. Each slot is a
 * choice point: its candidates the builder accepts are tried in random order, and a pick after which a slot reads
 * invalid, or after which the rest of the build can't be filled, is taken back and the next tried. A slot that offers
 * nothing the builder accepts is left open and the search goes on without it.
 */
function extend(node: Node, search: Search): Generated | undefined {
  const { character, skipped } = node;
  const { content, now, target } = search;
  const slots = characterSlots(character.document, content);

  if (hasInvalid(slots)) {
    return undefined;
  }

  const slot = slots.filter((each) => isOpen(each)).find((open) => !skipped.includes(open.key));

  if (slot !== undefined) {
    return pickSlot(node, slot, search) ?? (search.lenient ? leave(node, slot, search) : undefined);
  }

  const { level } = character.document;

  return level >= target
    ? { character, unfilled: skipped, unmet: [] }
    : extend(
        {
          character: character.apply({ field: CharacterPatchField.Level, value: CharacterLevel.parse(level + 1) }, now),
          skipped,
        },
        search,
      );
}

/** The slots of `locks` that `character` does not hold the pick of: the slot never opened, or the pick was refused. */
function unmetLocks(
  character: Character,
  content: SlotContent,
  locks: ReadonlyArray<SlotPick>,
): ReadonlyArray<SlotKey> {
  const slots = characterSlots(character.document, content);

  return locks
    .values()
    .filter(({ slot, selection }) =>
      slots.every((each) => each.key !== slot || each.status !== SlotStatus.Filled || each.selection !== selection),
    )
    .map(({ slot }) => slot)
    .toArray();
}

/** Spends a dead end; false when none is left. */
function backOut(search: Search): boolean {
  if (search.left === undefined) {
    return true;
  }

  if (search.left === 0) {
    return false;
  }

  search.left = Backtracks.parse(search.left - 1);

  return true;
}

/** The weapons of `items` that fit the weapon of `theme`; none without either. */
function fittingWeapons(items: ItemContent | undefined, theme: GenerationTheme | undefined): ReadonlyArray<ItemEntry> {
  const weapon = theme?.weapon;

  return items === undefined || weapon === undefined
    ? []
    : [...items.values()].filter((entry) => fitsTheme(entry, weapon));
}

/**
 * What `slot` offers that the builder accepts, in random order, each checked only when asked for.
 * @yields {ChoiceValue} a candidate of `slot` that `slotRefusal` accepts.
 */
/** The font option a deity's data sets on the character that follows it (`deity:primary:font:heal`). */
const FONT_OPTION_PREFIX = 'deity:primary:font:';

/**
 * What `slot` offers `character` to try. A cleric's deity must give a divine font, which a philosophy such as
 * Atheists and Free Agents lacks, so the deity slot of a character that needs one offers only deities with a font,
 * as the sheet's picker does; otherwise the build is left with no divine font or divine skill to pick.
 */
function offered(character: Character, slot: OpenSlot, content: SlotContent): ReadonlyArray<ChoiceValue> {
  const candidates = slotCandidates(character.document, content, slot);

  if (slot.key !== DEITY_SLOT || !needsDeity(characterGrants(character.document, content).rollOptions)) {
    return candidates;
  }

  const withFont = candidates.filter(
    (id) =>
      content.lookup
        .entry(ContentId.parse(id))
        ?.characterOptions?.some((option) => option.startsWith(FONT_OPTION_PREFIX)) === true,
  );

  return withFont.length > 0 ? withFont : candidates;
}

/** The candidates of `slot` in the order they are tried: random, and heaviest first by chance when a theme weighs them. */
function tryOrder(
  character: Character,
  slot: OpenSlot,
  { content, source, theme, fitting, locks }: Search,
): ReadonlyArray<ChoiceValue> {
  const locked = locks.get(slot.key);

  if (locked !== undefined) {
    return [locked];
  }

  const candidates = offered(character, slot, content);
  const order = (picks: ReadonlyArray<ChoiceValue>): ReadonlyArray<ChoiceValue> =>
    theme === undefined
      ? shuffle(source, picks)
      : weightedShuffle(source, weighCandidates(slot, picks, { theme, content, fitting }));

  if (slot.subject.kind !== SlotSubjectKind.Skill) {
    return order(candidates);
  }

  // A skill slot offers every Lore the packs know (well over a hundred) beside the sixteen skills, so a uniform draw
  // trains Lores almost every time. The skills are tried first, and a Lore only once no skill can be picked.
  const lore = (pick: ChoiceValue): boolean => {
    const selector = content.skills.skill(pick)?.selector;

    return selector !== undefined && (selector === LORE || selector.startsWith(`${LORE}:`));
  };

  return [...order(candidates.filter((pick) => !lore(pick))), ...shuffle(source, candidates.filter(lore))];
}

function* acceptable(character: Character, slot: OpenSlot, search: Search): Generator<ChoiceValue> {
  const { content } = search;

  for (const selection of tryOrder(character, slot, search)) {
    if (slotRefusal(character.document, content, { slot: slot.key, selection }) === undefined) {
      yield selection;
    }
  }
}

/**
 * Whether `slot` is a choice among items the character owns (a Signature Weapon's weapon) that nothing fills: the
 * build holds no items while it is generated, so the pick that opened it is a dead end, taken back for another feat.
 * The lenient pass leaves such a slot open instead.
 */
function unfillableOwnedItem(character: Character, slot: OpenSlot, search: Search): boolean {
  const { content, lenient } = search;

  if (lenient || slot.subject.kind !== SlotSubjectKind.Choice) {
    return false;
  }

  return (
    content.lookup
      .entry(slot.subject.entry)
      ?.rules.some(
        (rule) => rule.key === RuleElementKey.ChoiceSet && !Array.isArray(rule.choices) && 'ownedKinds' in rule.choices,
      ) === true && acceptable(character, slot, search).next().done === true
  );
}

/**
 * The first completion of the build over one of `slot`'s candidates, tried in random order; undefined when none
 * completes. A slot with no candidate the builder accepts is left open instead, as nothing could fill it.
 */
function pickSlot(node: Node, slot: OpenSlot, search: Search): Generated | undefined {
  if (unfillableOwnedItem(node.character, slot, search)) {
    return undefined;
  }

  let tried = false;

  for (const selection of acceptable(node.character, slot, search)) {
    tried = true;

    const picked = node.character.apply(
      { field: CharacterPatchField.SelectSlot, slot: slot.key, selection },
      search.now,
    );

    const done = extend({ ...node, character: picked }, search);

    if (done !== undefined) {
      return done;
    }

    if (!backOut(search)) {
      return undefined;
    }
  }

  return tried || search.locks.has(slot.key) ? undefined : leave(node, slot, search);
}

/**
 * `start` taken from where it stands up to `level`, every slot it opens picked at random from what the slot offers
 * (the builder's own check, so a pick is never one `selectSlot` would refuse). It is a recursive backtracking
 * search: levels are filled in order, each open slot is a choice point, and a pick that leaves a slot invalid or the
 * build unfillable is undone and another tried. A slot nothing can be picked for is left in `unfilled`. If no build
 * fills every slot within the search's budget (a feat whose own choices undo each other, say), the search runs again
 * leaving such slots open. The same seed and character give the same one.
 */
export function generateCharacter({
  start,
  seed,
  level,
  content,
  now,
  items,
  treasure,
  runes,
  theme,
  locks = [],
}: GenerateInput): Generated {
  const source = seededPicks(seed);
  const kept = new Map(locks.map(({ slot, selection }) => [slot, selection]));
  const fitting = fittingWeapons(items, theme);
  const base = { content, source, now, target: level, theme, fitting, locks: kept };
  const root: Node = { character: start, skipped: [] };

  const searched = extend(root, { ...base, lenient: false, left: BACKTRACKS_MAX }) ??
    extend(root, { ...base, lenient: true, left: undefined }) ?? { character: start, unfilled: [], unmet: [] };

  const built = { ...searched, unmet: unmetLocks(searched.character, content, locks) };

  return items === undefined
    ? built
    : {
        ...built,
        character: generateGear({
          character: built.character,
          seed,
          items,
          slots: content,
          now,
          treasure,
          weapon: theme?.weapon,
          runes,
        }),
      };
}
