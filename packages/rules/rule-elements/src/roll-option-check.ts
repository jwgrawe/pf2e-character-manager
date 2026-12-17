import { NamespaceKind, RulesMessage } from '@pioneer/rules/core';
import type { EntrySlug, Predicate, RollOption } from '@pioneer/rules/core';
import { predicateOptions } from '@pioneer/rules/predicate';
import { message } from '@pioneer/shared/kernel';
import type { MessageDescriptor } from '@pioneer/shared/kernel';

import { RuleElementKey } from './rule-element-base';
import type { RuleElement } from './rule-element';
import type { ContentPack } from './content-pack';

/** Where in a pack a predicate reads an option that can never be set, and why it can't. */
export interface RollOptionIssue {
  /** The entry whose rules read the option. */
  readonly entry: EntrySlug;
  /** From the entry down to the predicate: `['rules', 2, 'predicate']`. */
  readonly path: ReadonlyArray<string | number>;
  readonly option: RollOption;
  readonly message: MessageDescriptor;
}

/** An entry's slug and rule elements, whatever kind of definition holds them. */
interface RuledEntry {
  readonly slug: EntrySlug;
  readonly rules?: ReadonlyArray<RuleElement> | undefined;
}

const SEPARATOR = ':';

function ruledEntries(pack: ContentPack): ReadonlyArray<RuledEntry> {
  return [...pack.ancestries, ...pack.variantRules, ...pack.otherEntries];
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Every predicate under `value` with its path: a `predicate` field of an element, a suboption or a choice. */
function* predicatesIn(
  value: unknown,
  path: ReadonlyArray<string | number>,
): Generator<readonly [Predicate, ReadonlyArray<string | number>]> {
  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) {
      yield* predicatesIn(item, [...path, index]);
    }

    return;
  }

  if (!isRecord(value)) {
    return;
  }

  for (const [key, child] of Object.entries(value)) {
    if (key === 'predicate' && Array.isArray(child)) {
      // A parsed element's `predicate` is a tree: `Predicate` decodes the stored table.
      yield [child as Predicate, [...path, key]];
    } else {
      yield* predicatesIn(child, [...path, key]);
    }
  }
}

/** What the packs' rule elements can set: toggles' suboptions by their option, and every option or prefix set. */
interface Setters {
  /** The suboptions each toggle with suboptions offers, by the toggle's option. */
  readonly modes: ReadonlyMap<RollOption, ReadonlySet<string>>;
  /** Options a `RollOption` element sets outright (and each toggle's `<option>:<suboption>`). */
  readonly options: ReadonlySet<string>;
  /** Namespaces a `ChoiceSet` writes its pick under: any option in them can be set. */
  readonly picked: ReadonlySet<string>;
}

function settersOf(packs: ReadonlyArray<ContentPack>): Setters {
  const modes = new Map<RollOption, Set<string>>();
  const options = new Set<string>();
  const picked = new Set<string>();

  for (const element of packs.flatMap(ruledEntries).flatMap(({ rules = [] }) => rules)) {
    if (element.key === RuleElementKey.RollOption) {
      options.add(element.option);

      for (const { value } of element.suboptions ?? []) {
        options.add(`${element.option}${SEPARATOR}${value}`);

        if (element.toggleable === true) {
          const offered = modes.get(element.option) ?? new Set<string>();
          offered.add(value);
          modes.set(element.option, offered);
        }
      }
    }

    if (element.key === RuleElementKey.ChoiceSet && element.rollOption !== undefined) {
      picked.add(element.rollOption);
    }
  }

  return { modes, options, picked };
}

/** A toggle an option is a suboption of: the toggle's option, the option's suboption, and what the toggle offers. */
type Mode = readonly [RollOption, string, ReadonlySet<string>];

/** The toggle `option` is a suboption of, the longest that fits, or undefined when it is under none. */
function modeOf(option: RollOption, modes: Setters['modes']): Mode | undefined {
  let found: Mode | undefined;

  for (const [toggle, offered] of modes) {
    if (option.startsWith(`${toggle}${SEPARATOR}`) && (found === undefined || toggle.length > found[0].length)) {
      const [suboption = ''] = option.slice(toggle.length + SEPARATOR.length).split(SEPARATOR);
      found = [toggle, suboption, offered];
    }
  }

  return found;
}

/** Whether a `ChoiceSet` of the packs writes picks to a namespace `option` is in. */
function pickable(option: RollOption, picked: Setters['picked']): boolean {
  return [...picked].some((namespace) => option.startsWith(`${namespace}${SEPARATOR}`));
}

/** The namespace `pack` itself declares known that `option` falls under, unless another of `packs` declares it too. */
function ownKnownNamespace(
  option: RollOption,
  pack: ContentPack,
  packs: ReadonlyArray<ContentPack>,
): string | undefined {
  const declared: Readonly<Record<string, NamespaceKind | undefined>> = pack.rollOptionNamespaces;

  for (let end = option.length; end > 0; end = option.lastIndexOf(SEPARATOR, end - 1)) {
    const namespace = option.slice(0, end);
    const kind = declared[namespace];

    if (kind !== undefined) {
      // The core rules pack (the one with the proficiency table) holds the engine's own namespaces, which the engine
      // sets itself (`self:level`, `option:hands-free`), so neither it nor a pack restating one of them is checked.
      const shared =
        pack.proficiencyBonus !== undefined ||
        packs.some((other) => other !== pack && namespace in other.rollOptionNamespaces);

      return kind === NamespaceKind.Known && !shared ? namespace : undefined;
    }
  }

  return undefined;
}

/** Why `option` can never be set, or undefined when something can set it (or the situation may supply it). */
function problemOf(
  option: RollOption,
  { pack, packs, setters }: { pack: ContentPack; packs: ReadonlyArray<ContentPack>; setters: Setters },
): MessageDescriptor | undefined {
  const mode = modeOf(option, setters.modes);

  if (mode !== undefined) {
    const [toggle, suboption, offered] = mode;

    return offered.has(suboption)
      ? undefined
      : message(RulesMessage.RollOptionUnknownSuboption, {
          option,
          toggle,
          suboptions: [...offered].join(', '),
        });
  }

  const namespace = ownKnownNamespace(option, pack, packs);

  if (namespace === undefined || setters.options.has(option) || pickable(option, setters.picked)) {
    return undefined;
  }

  return message(RulesMessage.RollOptionNeverSet, { option, namespace });
}

/**
 * The options `pack`'s predicates read that nothing can ever set (F2), with `packs` (the pack among them, or not) as
 * the content that may set them, so a typo or a renamed mode is reported instead of a line that silently never
 * applies:
 *
 * - an option under a toggle's own option (`option:gloam-mode:mirorr`) that is not one of that toggle's suboptions.
 *   While the toggle is on its suboptions are known (`characterFacts`), so such an option would read false forever;
 * - an option in a namespace the pack itself declares known (`rollOptionNamespaces`) that no `RollOption` element sets
 *   and no `ChoiceSet` writes. A namespace another pack declares too is that pack's to check, and the core rules
 *   pack's (`self`, `feat`) are the engine's, which sets their options itself.
 *
 * Situational options (`option:mental`, `inflicts:grabbed`) are never reported: the roll supplies them.
 */
export function rollOptionIssues(
  pack: ContentPack,
  packs: ReadonlyArray<ContentPack> = [],
): ReadonlyArray<RollOptionIssue> {
  const all = packs.includes(pack) ? packs : [...packs, pack];
  const context = { pack, packs: all, setters: settersOf(all) };
  const issues: Array<RollOptionIssue> = [];

  for (const { slug, rules = [] } of ruledEntries(pack)) {
    for (const [predicate, path] of predicatesIn(rules, ['rules'])) {
      for (const option of predicateOptions(predicate)) {
        const problem = problemOf(option, context);

        if (problem !== undefined) {
          issues.push({ entry: slug, path, option, message: problem });
        }
      }
    }
  }

  return issues;
}
