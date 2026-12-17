/**
 * Builds golden characters for tests from a short, readable spec over the official packs: each slot the build opens is
 * filled with the first unused pick that matches the slot and that the slot offers, the way a player picks them in the
 * builder. Picks name content by slug (`feat:toughness`), by name (`Toughness`), by skill selector (`skill:athletics`)
 * or, for a boost, by attribute (`str`). Test support only; nothing here is part of the app.
 */
import { ChoiceValue } from '@pioneer/rules/rule-elements';
import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import { AncestryId, ContentId, LoreChoice } from '@pioneer/rules/sdk';
import type { SlotKey } from '@pioneer/rules/sdk';
import { fixedClock, newId, UserId } from '@pioneer/shared/kernel';

import { Character } from '../character';
import { CharacterId, CharacterLevel, CharacterName } from '../character-fields';
import { CharacterPatchField } from '../character-patch';
import { SlotStatus, SlotSubjectKind } from '../character-slot';
import type { CharacterSlot } from '../character-slot';
import { characterSlots } from '../character-slot-status';
import type { CharacterDocument } from '../character-document';
import { InventoryItemSchema } from '../inventory';
import type { InventoryItem } from '../inventory';
import { itemContent } from '../inventory-content';
import { featSlots } from '../feat-slots';
import { PrerequisiteStatus } from '../prerequisite-status';
import { slotCandidates } from '../slot-candidates';
import { slotContent } from '../slot-reads';
import type { SlotContent } from '../slot-reads';

/** A pick for a slot: the slot it goes in (its key, or a pattern over its key and the name of what opened it) and what is picked. */
export interface GoldenPick {
  /** Absent: the first open slot that offers the value. */
  readonly slot?: string | RegExp;
  readonly value: string;
}

/** An item the character owns: by `<pack>/<slug>`, how it is carried, its runes and whether it is invested. */
export interface GoldenItem {
  readonly slug: string;
  readonly carry?: 'worn' | 'held1' | 'held2' | 'stowed';
  readonly invested?: true;
  readonly quantity?: number;
  readonly runes?: { readonly potency?: 1 | 2 | 3 | 4; readonly striking?: 1 | 2 | 3; readonly resilient?: 1 | 2 | 3 };
}

export interface GoldenSpec {
  readonly name: string;
  readonly level: number;
  /** The ancestry, by slug or name. */
  readonly ancestry: string;
  readonly picks: ReadonlyArray<GoldenPick>;
  readonly items?: ReadonlyArray<GoldenItem>;
  /** Offer legacy (pre-Remaster) content in the slots, as an import of a legacy build does. Off by default. */
  readonly legacyContent?: boolean;
}

export interface GoldenBuild {
  readonly document: CharacterDocument;
  readonly content: SlotContent;
  /** Picks no open slot took. */
  readonly unused: ReadonlyArray<GoldenPick>;
  /** Slots left open, as `<key> (<what opened it>)`. */
  readonly open: ReadonlyArray<string>;
  /** Slots whose pick reads invalid. */
  readonly invalid: ReadonlyArray<string>;
}

const NOW = fixedClock('2026-12-17T10:00:00Z').now();
const OWNER = UserId.parse('00000000-0000-4000-8000-0000000901de');

function nameOf(slot: CharacterSlot): string {
  if (slot.status === SlotStatus.Hidden) {
    return '';
  }

  const { subject } = slot;

  return subject.kind === SlotSubjectKind.Choice ? String(subject.entryName ?? subject.entry) : subject.kind;
}

/** Whether `slot` is the one a pick names: its key, or a pattern over `<key> <what opened it>`. */
function slotMatches(pick: GoldenPick, slot: CharacterSlot): boolean {
  if (pick.slot === undefined) {
    return true;
  }

  return typeof pick.slot === 'string' ? pick.slot === slot.key : pick.slot.test(`${slot.key} ${nameOf(slot)}`);
}

/** The names a candidate answers to: its value, its entry's slug and name, its skill's selector and name, a Lore topic's selector. */
function candidateNames(candidate: ChoiceValue, content: SlotContent): ReadonlyArray<string> {
  const names = [String(candidate)];
  const id = ContentId.safeParse(candidate);

  if (id.success) {
    const entry = content.lookup.entry(id.data);

    if (entry !== undefined) {
      names.push(String(entry.slug), String(entry.name));
    }
  }

  const skill = content.skills.skill(candidate);

  if (skill !== undefined) {
    names.push(String(skill.selector), String(skill.name));
  }

  // A Lore a choice names by topic (`lore:forest`, the scout's terrain) answers to its skill's selector too.
  if (LoreChoice.safeParse(candidate).success) {
    names.push(`skill:${String(candidate)}`);
  }

  const language = content.languages.language(candidate);

  if (language !== undefined) {
    names.push(String(language.name));
  }

  return names.map((name) => name.toLowerCase());
}

/**
 * A feat slot's feats whose prerequisites can't be checked (Ancestral Longevity's "at least 100 years old"): the
 * engine accepts them, though the builder only offers those it can check, so a spec that names one, as an imported
 * build holds it, places it.
 */
function uncheckedFeats(document: CharacterDocument, content: SlotContent, slot: CharacterSlot): ReadonlyArray<ChoiceValue> {
  const feat = featSlots(document, content).find(({ key }) => key === slot.key);

  return (feat?.options ?? [])
    .filter((option) => option.status === PrerequisiteStatus.Unknown && option.locked === undefined)
    .map((option) => ChoiceValue.parse(option.value));
}

/** The pick `value` names among `slot`'s candidates, if it offers it, or among its feats no prerequisite check settles. */
function offered(
  document: CharacterDocument,
  content: SlotContent,
  slot: CharacterSlot,
  value: string,
): ChoiceValue | undefined {
  const wanted = value.toLowerCase();
  // An entry's slug in the grant lookup has no kind (`toughness`); a spec may name it with one (`feat:toughness`).
  const bare = wanted.replace(/^[a-z-]+:(?=[a-z0-9-]+$)/u, '');
  const named = (candidate: ChoiceValue): boolean => {
    const names = candidateNames(candidate, content);

    return names.includes(wanted) || names.includes(bare);
  };

  return slotCandidates(document, content, slot).find(named) ?? uncheckedFeats(document, content, slot).find(named);
}

function carryOf(carry: GoldenItem['carry']): InventoryItem['carry'] {
  switch (carry) {
    case 'worn':
      return InventoryItemSchema.shape.carry.parse({ state: 'worn' });
    case 'held1':
      return InventoryItemSchema.shape.carry.parse({ state: 'held', hands: 1 });
    case 'held2':
      return InventoryItemSchema.shape.carry.parse({ state: 'held', hands: 2 });
    default:
      return InventoryItemSchema.shape.carry.parse({ state: 'stowed' });
  }
}

function inventoryOf(registry: ContentRegistry, items: ReadonlyArray<GoldenItem>): Array<InventoryItem> {
  const content = [...itemContent(registry).values()];

  return items.map((spec, index): InventoryItem => {
    const [pack, slug] = spec.slug.split('/');
    const entries = content.filter((each) => String(each.pack) === pack && String(each.slug) === slug);
    const [entry] = entries;

    if (entry === undefined || entries.length > 1) {
      throw new Error(`Golden item ${spec.slug} is not in the packs once`);
    }

    const runes = spec.runes === undefined ? undefined : { ...spec.runes, property: [] };

    return InventoryItemSchema.parse({
      id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      item: entry.id,
      quantity: spec.quantity ?? 1,
      carry: carryOf(spec.carry),
      ...(spec.invested === true ? { invested: true } : {}),
      ...(runes === undefined ? {} : { runes }),
    });
  });
}

/** The character `spec` describes, built over `registry`, and whatever of the spec could not be placed. */
export function buildGolden(registry: ContentRegistry, spec: GoldenSpec): GoldenBuild {
  const content = slotContent(registry, [], spec.legacyContent === true);
  const ancestry = registry
    .ancestries()
    .find((each) => String(each.definition.slug) === spec.ancestry || String(each.definition.name) === spec.ancestry);

  if (ancestry === undefined) {
    throw new Error(`Golden ancestry ${spec.ancestry} is not in the packs`);
  }

  let character = Character.create({
    id: CharacterId.parse(newId()),
    ownerId: OWNER,
    name: CharacterName.parse(spec.name),
    ancestry: AncestryId.parse(ancestry.id),
    level: CharacterLevel.parse(spec.level),
    now: NOW,
  });
  const unused = [...spec.picks];
  let progress = true;

  while (progress) {
    progress = false;

    for (const slot of characterSlots(character.document, content)) {
      if (slot.status !== SlotStatus.Open) {
        continue;
      }

      const index = unused.findIndex(
        (pick) => slotMatches(pick, slot) && offered(character.document, content, slot, pick.value) !== undefined,
      );

      if (index === -1) {
        continue;
      }

      const [pick] = unused.splice(index, 1);
      const selection = offered(character.document, content, slot, pick!.value)!;
      character = character.apply({ field: CharacterPatchField.SelectSlot, slot: slot.key as SlotKey, selection }, NOW);
      progress = true;
      break;
    }
  }

  const document: CharacterDocument = {
    ...character.document,
    inventory: { ...character.document.inventory, items: inventoryOf(registry, spec.items ?? []) },
  };
  const slots = characterSlots(document, content);

  return {
    document,
    content,
    unused,
    open: slots.filter((slot) => slot.status === SlotStatus.Open).map((slot) => `${slot.key} (${nameOf(slot)})`),
    invalid: slots.filter((slot) => slot.status === SlotStatus.Invalid).map((slot) => `${slot.key} (${nameOf(slot)})`),
  };
}
