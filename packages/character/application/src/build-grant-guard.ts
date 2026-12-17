import { CharacterPatchField } from '@pioneer/character/domain';
import type { Character, CharacterPatch } from '@pioneer/character/domain';
import type { ContentRegistry } from '@pioneer/rules/rule-elements';

import { assertBoonAllowed } from './boon-guard';
import { assertRitualAllowed } from './ritual-guard';
import { assertSpellNeedsAccess } from './spell-access-guard';

/** Whether `patch` adds to what the build lists from the content (spell access, a boon, a ritual), which the content must have. */
export function addsFromContent(patch: CharacterPatch): boolean {
  return (
    patch.field === CharacterPatchField.GrantSpellAccess ||
    patch.field === CharacterPatchField.AddBoon ||
    patch.field === CharacterPatchField.AddRitual
  );
}

/** Refuses a grant of spell access, a boon or a ritual the content does not allow; any other edit passes. */
export function assertGrantAllowed(registry: ContentRegistry, character: Character, patch: CharacterPatch): void {
  if (patch.field === CharacterPatchField.GrantSpellAccess) {
    assertSpellNeedsAccess(registry, character, patch.spell);
  }

  assertBoonAllowed(registry, character, patch);
  assertRitualAllowed(registry, character, patch);
}
