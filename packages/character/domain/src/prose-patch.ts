import type { CharacterPatch, CharacterPatchField } from './character-patch';

/** The edits that write the appearance, the personality or the portrait. */
export type ProsePatch = Extract<
  CharacterPatch,
  {
    readonly field:
      | typeof CharacterPatchField.SetAppearance
      | typeof CharacterPatchField.SetPersonality
      | typeof CharacterPatchField.SetPortrait;
  }
>;
