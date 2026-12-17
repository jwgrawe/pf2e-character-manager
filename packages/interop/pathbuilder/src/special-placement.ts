import { characterGrants } from '@pioneer/character/domain';
import type { CharacterDocument } from '@pioneer/character/domain';
import type { ChoiceSlot } from '@pioneer/rules/grants';
import { ChoiceValue } from '@pioneer/rules/rule-elements';
import { ContentId, ContentKind } from '@pioneer/rules/sdk';
import type { SlotKey } from '@pioneer/rules/sdk';
import { foldName } from '@pioneer/shared/utils';

import { picking } from './choice-search';
import type { PathbuilderName } from './import-kind';
import type { SpellPlacementContent } from './spell-listing';

/**
 * The patterns that read a choice's answer out of a special, each for the choices whose flag is named so: a cleric's
 * "Domain: Sun" answers Domain Initiate's domain, "Redemption Cause (Holy)" the Cause (without the sanctification in
 * parentheses), "Healing Font" the Divine Font (Healing, Harmful). Kept to their own choices, so "Healing Font" doesn't
 * also answer a domain choice that offers Healing beside Sun.
 */
const PATTERNS: ReadonlyArray<readonly [flag: RegExp, special: RegExp]> = [
  [/domain/iu, /^domain:\s*(.+)$/iu],
  [/cause/iu, /^(.+?)\s+cause(?:\s*\(.*\))?$/iu],
  [/font/iu, /^(.+?)\s+font$/iu],
];

/** A trailing parenthetical: "Holy Aura (Champion)". */
const PARENTHETICAL = /\s*\([^)]*\)$/u;

/**
 * The names, folded, the specials answer a choice flagged `flag` with: each special, without a parenthetical, and what
 * the patterns for the flag read from it.
 */
function answers(specials: ReadonlyArray<string>, flag: string): ReadonlySet<string> {
  const patterns = PATTERNS.filter(([named]) => named.test(flag)).map(([, special]) => special);

  return new Set(
    specials.flatMap((special) =>
      [
        special,
        special.replace(PARENTHETICAL, ''),
        ...patterns.flatMap((pattern) => pattern.exec(special)?.[1] ?? []),
      ].map((name) => foldName(name)),
    ),
  );
}

/** Whether a choice picks feats: a feat slot is the feat placement's to fill, never a special's. */
function picksFeats(slot: ChoiceSlot, content: SpellPlacementContent): boolean {
  return slot.options.some((option) => {
    const id = ContentId.safeParse(option.value);

    return id.success && content.slots.lookup.entry(id.data)?.kind === ContentKind.Feat;
  });
}

/**
 * Whether a choice sits on a class feature or a feat: a special names those choices' answers. A variant rule's choice
 * (Automatic Bonus Progression's skill potency) isn't one a special answers, though Pathbuilder lists skills among them.
 */
function onFeature(slot: ChoiceSlot, content: SpellPlacementContent): boolean {
  const kind = content.slots.lookup.entry(slot.origin.entry)?.kind;

  return kind === ContentKind.ClassFeature || kind === ContentKind.Feat;
}

/** The open choice of a feature the specials answer: exactly one of its options is named so. */
function answered(
  document: CharacterDocument,
  content: SpellPlacementContent,
  specials: ReadonlyArray<string>,
): readonly [SlotKey, ChoiceValue] | undefined {
  for (const slot of characterGrants(document, content.slots).open) {
    if (picksFeats(slot, content) || !onFeature(slot, content)) {
      continue;
    }

    const wanted = answers(specials, String(slot.flag));
    const named = slot.options.filter((option) => wanted.has(foldName(String(option.label))));

    if (named.length === 1 && named[0] !== undefined) {
      return [slot.key, ChoiceValue.parse(named[0].value)];
    }
  }

  return undefined;
}

/** The picks the export's specials answer, and the document with them. */
export interface SpecialPlacement {
  readonly choices: Readonly<Record<SlotKey, ChoiceValue>>;
}

/** No more passes than this: each pick may open another choice (a cause, then its reaction's options). */
const PASSES = 8;

/**
 * The open choices of class features and feats (not feat slots) that Pathbuilder's specials name: a cleric's "Domain:
 * Sun" answers Domain Initiate's domain, a champion's "Redemption Cause (Holy)" the Cause, "Holy" the sanctification,
 * "Healing Font" the Divine Font.
 * A choice is answered only when exactly one of its options carries a name a special gives; one at a time, as each pick
 * may open another.
 */
export function placeSpecials(
  document: CharacterDocument,
  content: SpellPlacementContent,
  specials: ReadonlyArray<PathbuilderName>,
): SpecialPlacement {
  const names = specials.map(String);
  let current = document;
  const choices: Record<SlotKey, ChoiceValue> = {};

  for (let pass = 0; pass < PASSES; pass += 1) {
    const pick = answered(current, content, names);

    if (pick === undefined) {
      break;
    }

    choices[pick[0]] = pick[1];
    current = picking(current, pick);
  }

  return { choices };
}
