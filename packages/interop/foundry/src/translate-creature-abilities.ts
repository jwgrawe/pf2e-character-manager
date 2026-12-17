import type { RuleElement } from '@pioneer/rules/rule-elements';
import { RichText, Trait } from '@pioneer/rules/sdk';
import { present } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { itemSystem, Traits } from './creature-embedded';
import type { Embedded } from './creature-embedded';
import { FoundryDocument } from './foundry-document';
import { expandLocalize } from './foundry-lang';
import { htmlToRichText } from './html-rich-text';
import { KindDataGapReason, report } from './kind-data-gaps';
import type { KindInput } from './kind-data-gaps';
import { remasterTraits } from './legacy-traits';
import { actionData } from './translate-action';
import { translateRules } from './translate-rules';

/** A creature's `action` items as abilities: passive traits, actions, reactions and free actions. */

const HTML_MAX = 1_000_000;
const REACTION = 'reaction';

const Description = z.looseObject({ value: z.string().max(HTML_MAX).default('') });

const FoundryAbility = z.looseObject({
  description: Description.default({ value: '' }),
  traits: Traits.default({ value: [] }),
});

/** What the action translator reads of an ability: its cost and the usage paragraphs of its description. */
const Usage = z.looseObject({
  cost: z.string().optional(),
  trigger: RichText.optional(),
  requirementsText: RichText.optional(),
  frequency: z.looseObject({}).optional(),
});

type Usage = z.infer<typeof Usage>;

/**
 * The ability's usage, read from its description after `@Localize` expands, since Foundry keeps a reaction's trigger
 * in a glossary entry. Reported when the item is not shaped as an action.
 */
function usageOf(item: Embedded, html: string, input: KindInput): Usage | undefined {
  // An effect item on a creature is left out on purpose, so its self effect has no entry to point at and is no gap.
  const { selfEffect: _selfEffect, ...own } = item.system;
  const system = { ...own, description: { value: html } };
  const { _id: id } = item;
  const parsed = FoundryDocument.safeParse({ _id: id, name: item.name, type: 'action', system });

  return parsed.success ? Usage.safeParse(actionData({ ...input, document: parsed.data })).data : undefined;
}

function rulesOf(item: Embedded, input: KindInput): ReadonlyArray<RuleElement> {
  const raws = Array.isArray(item.system['rules']) ? item.system['rules'] : [];

  const translation = translateRules(input.envelope.id, raws, {
    lang: input.lang ?? {},
    values: { item: item.name },
    references: input.references,
    ...present({ senses: input.senses }),
  });

  for (const { key, raw } of translation.untranslated) {
    report(input.log, { reason: KindDataGapReason.UnmappedField, field: `abilities.rules.${key}`, raw });
  }

  return translation.rules;
}

/**
 * A reaction whose trigger is its first paragraph, with no "Trigger" label, set off from an "Effect" paragraph by a rule
 * (Soul Anchor, Ferocious Fall): the description with that paragraph labelled as a trigger, or undefined when it has no
 * such shape. A reaction written otherwise (a glossary line) has no trigger text to take.
 */
const UNLABELLED_TRIGGER =
  /^\s*<p>(?<trigger>(?:(?!<\/p>).)+)<\/p>\s*<hr\s*\/?>\s*(?=<p>\s*<strong>Effect<\/strong>)/su;

function labelledTrigger(html: string): string | undefined {
  const trigger = UNLABELLED_TRIGGER.exec(html)?.groups?.['trigger'];

  return trigger === undefined
    ? undefined
    : html.replace(UNLABELLED_TRIGGER, () => `<p><strong>Trigger</strong> ${trigger}</p><hr />`);
}

/** An ability's usage and the description it was read from. */
interface TriggeredUsage {
  readonly usage: Usage | undefined;
  readonly html: string;
}

/** The ability's usage: that of its description, or of it with an unlabelled trigger paragraph labelled when a reaction has none. */
function usageWithTrigger(item: Embedded, html: string, input: KindInput): TriggeredUsage {
  const usage = usageOf(item, html, input);
  const labelled = usage?.cost === REACTION && usage.trigger === undefined ? labelledTrigger(html) : undefined;

  return labelled === undefined ? { usage, html } : { usage: usageOf(item, labelled, input), html: labelled };
}

/** The cost an ability keeps: a reaction with no trigger would not validate, so it is reported and kept as text. */
function costOf(usage: Usage | undefined, item: Embedded, input: KindInput): string | undefined {
  if (usage?.cost === REACTION && usage.trigger === undefined) {
    report(input.log, { reason: KindDataGapReason.UnmappedField, field: 'abilities.trigger', raw: item.name });

    return undefined;
  }

  return usage?.cost;
}

function abilityOf(item: Embedded, input: KindInput): object | undefined {
  const system = itemSystem(FoundryAbility, item, input);

  if (system === undefined) {
    return undefined;
  }

  const expanded = expandLocalize(system.description.value, input.lang ?? {}, { item: item.name });
  const { usage, html: text } = usageWithTrigger(item, expanded.text, input);
  const cost = costOf(usage, item, input);

  return {
    name: item.name,
    ...present({ cost }),
    ...present({ trigger: usage?.trigger, requirements: usage?.requirementsText, frequency: usage?.frequency }),
    traits: remasterTraits(system.traits.value).filter((trait) => Trait.safeParse(trait).success),
    description: htmlToRichText(text, input.links).richText,
    rules: rulesOf(item, input),
  };
}

/** The creature's abilities, one per `action` item. */
export function abilitiesOf(items: ReadonlyArray<Embedded>, input: KindInput): ReadonlyArray<object> {
  return items.filter((item) => item.type === 'action').flatMap((item) => abilityOf(item, input) ?? []);
}
