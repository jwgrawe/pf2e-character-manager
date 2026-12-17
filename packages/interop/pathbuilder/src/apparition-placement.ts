import { LoreName, loreTopicOf } from '@pioneer/character/domain';
import type { CharacterDocument } from '@pioneer/character/domain';
import type { ChoiceSlot } from '@pioneer/rules/grants';
import { RuleElementKey } from '@pioneer/rules/rule-elements';
import type { ChoiceValue } from '@pioneer/rules/rule-elements';
import { ContentId, Selector } from '@pioneer/rules/sdk';
import type { SlotKey } from '@pioneer/rules/sdk';

import { openPicks, picking } from './choice-search';
import type { ChoicePick } from './choice-search';
import type { PathbuilderImport } from './read-pathbuilder-export';
import type { SpellPlacementContent } from './spell-listing';

/** The class feature tag Foundry gives an Animist's apparitions (ADR-0092). */
const APPARITION_TAG = 'tag:animist-apparition';

/** The flags of the choices that attune and pick a primary apparition begin so. */
const APPARITION_FLAG = 'apparition-';

/** The apparition choices made, by slot. */
export type ApparitionPicks = Readonly<Record<SlotKey, ChoiceValue>>;

/** The picks that attune an Animist's apparitions, in the slots the character has. */
export interface ApparitionPlacement {
  readonly choices: ApparitionPicks;
}

const LORE_SELECTOR = 'skill:lore:';

/** The topics of the Lores an apparition trains: its `Proficiency` elements on `skill:lore:<topic>`. */
function loresOf(content: SpellPlacementContent, id: ContentId): ReadonlyArray<string> {
  const rules = content.slots.lookup.entry(id)?.rules ?? [];

  return rules.flatMap((rule) => {
    const selector = rule.key === RuleElementKey.Proficiency ? Selector.safeParse(rule.selector).data : undefined;

    return selector?.startsWith(LORE_SELECTOR) === true ? [selector.slice(LORE_SELECTOR.length)] : [];
  });
}

/** Whether the entry is one of the apparitions the Animist attunes to. */
function isApparition(content: SpellPlacementContent, id: ContentId): boolean {
  return content.slots.lookup.entry(id)?.rollOptions.some((option) => option === APPARITION_TAG) === true;
}

/** Whether the choice is one of an Animist's apparition choices (an attunement, or the primary pick). */
function isApparitionSlot(slot: ChoiceSlot): boolean {
  return slot.flag.startsWith(APPARITION_FLAG);
}

/** The topics of the Lores an export names, as a Lore's selector spells them. */
function exportedTopics(value: PathbuilderImport): ReadonlySet<string> {
  return new Set(
    value.lores.flatMap(({ name }) => {
      const lore = LoreName.safeParse(name);

      return lore.success ? (loreTopicOf(lore.data) ?? []) : [];
    }),
  );
}

/** Whether every Lore the apparition trains is one the export lists: the export carries the apparition's skills. */
function exportCarriesLores(
  content: SpellPlacementContent,
  topics: ReadonlySet<string>,
  [, value]: ChoicePick,
): boolean {
  const id = ContentId.safeParse(value);

  if (!id.success || !isApparition(content, id.data)) {
    return false;
  }

  const lores = loresOf(content, id.data);

  return lores.length > 0 && lores.every((topic) => topics.has(topic));
}

/** The apparition choices still open: an attunement, or the primary pick once the character has apparitions to pick from. */
function openApparitions(document: CharacterDocument, content: SpellPlacementContent): Array<ChoicePick> {
  return openPicks(document, content, isApparitionSlot);
}

/** The most picks that can be made: an attunement for each of the four apparitions, and the primary. */
const PICKS_MAX = 5;

/** Pathbuilder names no apparition, only the Lores each trains, so one is attuned when the export lists all its Lores (ADR-0092). */
export function placeApparitions(
  document: CharacterDocument,
  content: SpellPlacementContent,
  value: PathbuilderImport,
): ApparitionPlacement {
  const topics = exportedTopics(value);

  if (topics.size === 0) {
    return { choices: {} };
  }

  const place = (placed: CharacterDocument, choices: ApparitionPicks, picksLeft: number): ApparitionPlacement => {
    const pick =
      picksLeft === 0
        ? undefined
        : openApparitions(placed, content).find((each) => exportCarriesLores(content, topics, each));

    if (pick === undefined) {
      return { choices };
    }

    const [slot, chosen] = pick;

    return place(picking(placed, pick), { ...choices, [slot]: chosen }, picksLeft - 1);
  };

  return place(document, {}, PICKS_MAX);
}
