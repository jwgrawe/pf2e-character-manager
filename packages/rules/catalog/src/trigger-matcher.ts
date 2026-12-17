import type { ContentEntry } from '@pioneer/rules/rule-elements';
import { BlockKind, contentKey, ContentKind, InlineKind, TriggerEvent, TriggerEventType } from '@pioneer/rules/sdk';
import type { ActionData, ContentId, ContentKey, ContentText, InlineNode, RichText } from '@pioneer/rules/sdk';

/** Entry names by id, for a link in trigger text that shows its target's name rather than a label. */
export type RefNames = ReadonlyMap<ContentId, ContentText>;

/**
 * Trigger wordings the matcher knows, lowercased, without the closing full stop. A wording matches only the whole
 * trigger, so "You Strike a creature that is off-guard" stays unmatched rather than losing its condition.
 */
const KNOWN_TRIGGERS: ReadonlyMap<string, TriggerEvent> = new Map<string, TriggerEvent>([
  ['you roll initiative', { event: TriggerEventType.Initiative }],
  ['you roll for initiative', { event: TriggerEventType.Initiative }],
  ['your turn begins', { event: TriggerEventType.TurnStart }],
  ['you begin your turn', { event: TriggerEventType.TurnStart }],
  ['you start your turn', { event: TriggerEventType.TurnStart }],
  ['your turn starts', { event: TriggerEventType.TurnStart }],
  ['at the start of your turn', { event: TriggerEventType.TurnStart }],
  ['the start of your turn', { event: TriggerEventType.TurnStart }],
  ['your turn ends', { event: TriggerEventType.TurnEnd }],
  ['you end your turn', { event: TriggerEventType.TurnEnd }],
  ['you finish your turn', { event: TriggerEventType.TurnEnd }],
  ['at the end of your turn', { event: TriggerEventType.TurnEnd }],
  ['the end of your turn', { event: TriggerEventType.TurnEnd }],
  ['you cast a spell', { event: TriggerEventType.CastSpell }],
  [
    'you cast a focus spell',
    TriggerEvent.parse({ event: TriggerEventType.CastSpell, predicate: { nodes: ['item:trait:focus'], roots: [0] } }),
  ],
  [
    'you cast a cantrip',
    TriggerEvent.parse({ event: TriggerEventType.CastSpell, predicate: { nodes: ['item:trait:cantrip'], roots: [0] } }),
  ],
  ['you strike', { event: TriggerEventType.Strike }],
  ['you make a strike', { event: TriggerEventType.Strike }],
  ['you attempt a strike', { event: TriggerEventType.Strike }],
  ['you take damage', { event: TriggerEventType.DamageTaken }],
  ['you are dealt damage', { event: TriggerEventType.DamageTaken }],
  ['you are damaged', { event: TriggerEventType.DamageTaken }],
]);

/** The words an inline node shows; undefined for a node that carries more than words (a check, damage, a glyph). */
function inlineText(node: InlineNode, names: RefNames): string | undefined {
  if (node.type === InlineKind.Text) {
    return node.text;
  }

  if (node.type === InlineKind.Ref) {
    return node.label ?? names.get(node.id);
  }

  return undefined;
}

/** A one-paragraph trigger as plain words, or undefined when it is anything richer. */
function triggerWords(trigger: RichText, names: RefNames): string | undefined {
  const [block, ...rest] = trigger;

  if (block?.type !== BlockKind.Paragraph || rest.length > 0) {
    return undefined;
  }

  const words = block.content.map((node) => inlineText(node, names));

  return words.every((word) => word !== undefined) ? words.join('') : undefined;
}

/** Lowercase, single spaces, no closing full stop. */
function normalise(words: string): string {
  return words
    .replaceAll('’', "'")
    .replaceAll(/\s+/gu, ' ')
    .trim()
    .replace(/\s*\.$/u, '')
    .toLowerCase();
}

const NOT_WORDS = '<…>';

function phrasingText(node: InlineNode, names: RefNames): string {
  return inlineText(node, names) ?? NOT_WORDS;
}

/**
 * A trigger's wording normalised for grouping in the coverage report: lowercase, single spaces, no closing full stop,
 * and `<…>` for anything that isn't words (an unnamed link, a check, a glyph). Paragraphs are joined by ` / `, a blank one left out.
 */
export function triggerPhrasing(trigger: RichText, names: RefNames): string {
  const paragraphs = trigger.map((block) =>
    block.type === BlockKind.Paragraph ? block.content.map((node) => phrasingText(node, names)).join('') : NOT_WORDS,
  );

  return paragraphs
    .map((words) => normalise(words))
    .filter((words) => words !== '')
    .join(' / ');
}

/**
 * The structured event a trigger's wording names (play-and-campaigns.md, "Triggered abilities"), or undefined when the
 * matcher doesn't know it. It runs over the committed packs (ADR-0031); what it misses is set by hand.
 */
export function matchTrigger(trigger: RichText, names: RefNames): TriggerEvent | undefined {
  const words = triggerWords(trigger, names);

  return words === undefined ? undefined : KNOWN_TRIGGERS.get(normalise(words));
}

/** How an entry is used when it is an action: an action's data, or the action a feat or class feature is. */
export function entryAction(entry: ContentEntry): ActionData | undefined {
  if (entry.kind === ContentKind.Action) {
    return entry.data;
  }

  if (entry.kind === ContentKind.Feat || entry.kind === ContentKind.ClassFeature) {
    return entry.data.action;
  }

  return undefined;
}

/** Whether an action's requirements are wording the engine cannot test: text with no predicate beside it. */
function isWordingOnly({ requirementsText, requirements }: ActionData): boolean {
  return requirementsText !== undefined && requirements === undefined;
}

/** The event the matcher read for one entry. */
export interface TriggerMatch {
  readonly entry: ContentKey;
  readonly triggerEvent: TriggerEvent;
}

/**
 * For each entry whose action has a trigger but no event, the event its wording names. An entry that already has an
 * event keeps it, so a hand correction is never overwritten. An action whose requirements are only wording is skipped:
 * the engine can't read them, so its event needs a predicate set by hand, or it would fire when they aren't met.
 */
export function triggerMatches(entries: ReadonlyArray<ContentEntry>, names: RefNames): ReadonlyArray<TriggerMatch> {
  return entries.flatMap((entry) => {
    const action = entryAction(entry);

    if (action?.trigger === undefined || action.triggerEvent !== undefined || isWordingOnly(action)) {
      return [];
    }

    const triggerEvent = matchTrigger(action.trigger, names);

    return triggerEvent === undefined ? [] : [{ entry: contentKey(entry.pack, entry.slug), triggerEvent }];
  });
}
