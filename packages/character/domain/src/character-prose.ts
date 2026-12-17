import * as z from 'zod';

import type { CharacterDocument } from './character-document';
import { CharacterPatchField } from './character-patch';
import type { PortraitStamp } from './character-portrait-image';
import type { ProsePatch } from './prose-patch';

/** The most characters of plain text one prose field (appearance, personality) takes. */
export const CHARACTER_PROSE_MAX_LENGTH = 4000;

/** What the player types into a prose field: plain text, blank lines between paragraphs. Empty clears the field. */
export const CharacterProseInput = z.string().trim().max(CHARACTER_PROSE_MAX_LENGTH).brand<'CharacterProse'>();

export type CharacterProseInput = z.infer<typeof CharacterProseInput>;

/** `document` with the portrait stamp `value` sets, or none when it carries none. */
function withPortrait(document: CharacterDocument, value: PortraitStamp | undefined): CharacterDocument {
  const { portrait: _previous, ...rest } = document;

  return value === undefined ? rest : { ...rest, portrait: value };
}

/** `document` with the prose field or the portrait `patch` names written. */
export function withProse(document: CharacterDocument, patch: ProsePatch): CharacterDocument {
  switch (patch.field) {
    case CharacterPatchField.SetAppearance: {
      return { ...document, appearance: patch.value };
    }

    case CharacterPatchField.SetPersonality: {
      return { ...document, personality: patch.value };
    }

    case CharacterPatchField.SetPortrait: {
      return withPortrait(document, patch.value);
    }

    default: {
      const unreachable: never = patch;
      throw new TypeError(`Unhandled prose edit: ${JSON.stringify(unreachable)}`);
    }
  }
}
