import type { ContentListPatch, SpellAccessPatch } from './build-grant-patch';
import { CharacterPatchField } from './character-patch';
import type { CharacterPatch } from './character-patch';
import { DowntimePatchField } from './downtime-patch';
import type { DowntimePatch } from './downtime-patch';
import type { CustomEffectPatch, OverridePatch } from './override-patches';
import type { ProsePatch } from './prose-patch';
import { SpellbookPatchField } from './spellbooks';
import type { SpellbookPatch } from './spellbooks';
import { StoragePatchField } from './storage-patch';
import type { StoragePatch } from './storage-patch';
import type { UnplacedPickPatch } from './unplaced-pick-patch';

/** The edits that change the document apart from its slots and inventory: spell access, unplaced picks, boons, overrides, custom effects, prose. */
export type DocumentPatch =
  | SpellAccessPatch
  | UnplacedPickPatch
  | ContentListPatch
  | OverridePatch
  | CustomEffectPatch
  | ProsePatch
  | DowntimePatch
  | StoragePatch
  | SpellbookPatch;

const DOCUMENT_FIELD_LIST: ReadonlyArray<DocumentPatch['field']> = [
  CharacterPatchField.GrantSpellAccess,
  CharacterPatchField.RevokeSpellAccess,
  CharacterPatchField.DismissUnplacedFeat,
  CharacterPatchField.DismissUnplacedHeritage,
  CharacterPatchField.DismissUnplacedLanguage,
  CharacterPatchField.DismissUnplacedSpell,
  CharacterPatchField.RemoveCustomLanguage,
  CharacterPatchField.AddRitual,
  CharacterPatchField.RemoveRitual,
  CharacterPatchField.AddBoon,
  CharacterPatchField.RemoveBoon,
  CharacterPatchField.AddOverride,
  CharacterPatchField.EditOverride,
  CharacterPatchField.RemoveOverride,
  CharacterPatchField.AddCustomEffect,
  CharacterPatchField.ToggleCustomEffect,
  CharacterPatchField.RemoveCustomEffect,
  ...Object.values(DowntimePatchField),
  ...Object.values(StoragePatchField),
  ...Object.values(SpellbookPatchField),
  CharacterPatchField.SetAppearance,
  CharacterPatchField.SetPersonality,
  CharacterPatchField.SetPortrait,
];

const DOCUMENT_FIELDS: ReadonlySet<CharacterPatchField> = new Set(DOCUMENT_FIELD_LIST);

/** Whether `patch` changes the document apart from its slots and inventory (`DocumentPatch`). */
export function isDocumentPatch(patch: CharacterPatch): patch is DocumentPatch {
  return DOCUMENT_FIELDS.has(patch.field);
}

/** The edits that touch no inventory item, kit, container or rune: a field, a slot, or any `DocumentPatch`. */
export type UntargetedPatch = Extract<
  CharacterPatch,
  {
    readonly field:
      | typeof CharacterPatchField.Name
      | typeof CharacterPatchField.Level
      | typeof CharacterPatchField.SelectSlot
      | typeof CharacterPatchField.ClearSlot
      | typeof CharacterPatchField.OverrideSlot
      | DocumentPatch['field'];
  }
>;

const UNTARGETED_FIELDS: ReadonlySet<CharacterPatchField> = new Set<UntargetedPatch['field']>([
  CharacterPatchField.Name,
  CharacterPatchField.Level,
  CharacterPatchField.SelectSlot,
  CharacterPatchField.ClearSlot,
  CharacterPatchField.OverrideSlot,
  ...DOCUMENT_FIELD_LIST,
]);

export function isUntargetedPatch(patch: CharacterPatch): patch is UntargetedPatch {
  return UNTARGETED_FIELDS.has(patch.field);
}
