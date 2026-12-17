import { CharacterPatchField } from './character-patch';
import type { CharacterPatch } from './character-patch';

/** The edits that grant or revoke access to a spell. */
export type SpellAccessPatch = Extract<
  CharacterPatch,
  { readonly field: typeof CharacterPatchField.GrantSpellAccess | typeof CharacterPatchField.RevokeSpellAccess }
>;

/** The edits that put a ritual on the character's known rituals or take it off. */
export type RitualPatch = Extract<
  CharacterPatch,
  { readonly field: typeof CharacterPatchField.AddRitual | typeof CharacterPatchField.RemoveRitual }
>;

/** The edits that put a permanent boon on the build or take it off. */
export type BoonPatch = Extract<
  CharacterPatch,
  { readonly field: typeof CharacterPatchField.AddBoon | typeof CharacterPatchField.RemoveBoon }
>;

/** The edits that add a piece of content to a list the build keeps, or take it off: a boon or a ritual. */
export type ContentListPatch = BoonPatch | RitualPatch;

const CONTENT_LIST_FIELDS: ReadonlySet<CharacterPatchField> = new Set<ContentListPatch['field']>([
  CharacterPatchField.AddBoon,
  CharacterPatchField.RemoveBoon,
  CharacterPatchField.AddRitual,
  CharacterPatchField.RemoveRitual,
]);

/** Whether `patch` adds to or takes from the boons or the known rituals (`ContentListPatch`). */
export function isContentListPatch(patch: CharacterPatch): patch is ContentListPatch {
  return CONTENT_LIST_FIELDS.has(patch.field);
}
