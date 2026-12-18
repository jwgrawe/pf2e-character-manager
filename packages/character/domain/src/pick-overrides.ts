import { ChoiceValue } from '@pioneer/rules/rule-elements';
import { SlotKey } from '@pioneer/rules/sdk';
import * as z from 'zod';

import type { CharacterDocument } from './character-document';

/** The longest note a pick override carries. */
export const PICK_OVERRIDE_NOTE_MAX = 500;

/** The most pick overrides a build records. */
export const PICK_OVERRIDES_MAX = 200;

/**
 * A pick the player made anyway, past what the rules allow (ADR 0018, the owner's decision: "Pick anyway" is always
 * allowed and always flagged): the selection it was made for, and the player's note on why (a GM's ruling). The pick
 * itself is in `build.choices` like any other; this record only says it was an override, so the character shows it
 * flagged. A later ordinary pick or a clear of the slot drops the record.
 */
export const PickOverrideSchema = z.strictObject({
  selection: ChoiceValue,
  note: z.string().trim().max(PICK_OVERRIDE_NOTE_MAX).optional(),
});

export type PickOverride = z.infer<typeof PickOverrideSchema>;

export const PickOverridesSchema = z
  .record(SlotKey, PickOverrideSchema)
  .refine((overrides) => Object.keys(overrides).length <= PICK_OVERRIDES_MAX, {
    message: `At most ${PICK_OVERRIDES_MAX} pick overrides`,
  });

export type PickOverrides = z.infer<typeof PickOverridesSchema>;

/** The override recorded for `slot`, when its record still names the pick the slot holds. */
export function pickOverrideOf(document: CharacterDocument, slot: SlotKey): PickOverride | undefined {
  const record = document.build.pickOverrides[slot];

  return record !== undefined && document.build.choices[slot] === record.selection ? record : undefined;
}

/** `document` with `selection` in `slot` as an override, with its note (none clears the note). */
export function withPickOverride(
  document: CharacterDocument,
  { slot, selection, note }: { readonly slot: SlotKey; readonly selection: ChoiceValue; readonly note?: string | undefined },
): CharacterDocument {
  const trimmed = note?.trim();
  const record: PickOverride = trimmed === undefined || trimmed === '' ? { selection } : { selection, note: trimmed };

  return {
    ...document,
    build: {
      ...document.build,
      choices: { ...document.build.choices, [slot]: selection },
      pickOverrides: { ...document.build.pickOverrides, [slot]: record },
    },
  };
}

/** `document` with no override recorded for `slot`: an ordinary pick or a clear of the slot. */
export function withoutPickOverride(document: CharacterDocument, slot: SlotKey): CharacterDocument {
  if (!(slot in document.build.pickOverrides)) {
    return document;
  }

  const { [slot]: _dropped, ...pickOverrides } = document.build.pickOverrides;

  return { ...document, build: { ...document.build, pickOverrides } };
}
