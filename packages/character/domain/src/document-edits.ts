import type { Temporal } from '@pioneer/shared/kernel';

import { isContentListPatch } from './build-grant-patch';
import { withBuildListEdit } from './build-list-edits';
import type { CharacterDocument } from './character-document';
import { withOverrideEdit } from './character-override';
import { CharacterPatchField } from './character-patch';
import { withProse } from './character-prose';
import { withContentListEdit } from './content-list-edits';
import { withCustomEffectEdit } from './custom-effect';
import { withDowntimeEdit } from './downtime-edits';
import { isDowntimePatch } from './downtime-patch';
import type { EditInputs } from './item-purchase';
import type { DocumentPatch } from './patch-kinds';
import { isSpellbookPatch, withSpellbookEdit } from './spellbooks';
import { isStoragePatch, withStorageEdit } from './storage-patch';

export { isDocumentPatch } from './patch-kinds';

/** The user who makes an edit; an edit that names its author is refused without one. */
function editor(inputs: EditInputs): NonNullable<EditInputs['actor']> {
  if (inputs.actor === undefined) {
    throw new TypeError('An override or custom effect edit needs the user who makes it');
  }

  return inputs.actor;
}

/** Who makes an override or custom effect edit, and when: the actor must be named. */
function authored({ inputs, now }: DocumentEditContext): AuthoredEdit {
  return { actor: editor(inputs), actorRole: inputs.actorRole, now };
}

interface AuthoredEdit {
  readonly actor: NonNullable<EditInputs['actor']>;
  readonly actorRole: EditInputs['actorRole'];
  readonly now: Temporal.Instant;
}

/**
 * The document with `patch` made: a spell access or an unplaced pick on the build, an override, or a prose field. An
 * override edit takes its author from `inputs.actor`, and its id from `inputs.newOverrideId` when it adds one.
 */
export function withDocumentEdit(
  document: CharacterDocument,
  patch: DocumentPatch,
  context: DocumentEditContext,
): CharacterDocument {
  const { inputs } = context;

  if (isContentListPatch(patch)) {
    return withContentListEdit(document, patch);
  }

  if (isSpellbookPatch(patch)) {
    return withSpellbookEdit(document, patch);
  }

  if (isStoragePatch(patch)) {
    return withStorageEdit(document, patch);
  }

  if (isDowntimePatch(patch)) {
    return withDowntimeEdit(document, patch, inputs);
  }

  switch (patch.field) {
    case CharacterPatchField.GrantSpellAccess:
    case CharacterPatchField.RevokeSpellAccess:
    case CharacterPatchField.DismissUnplacedFeat:
    case CharacterPatchField.DismissUnplacedHeritage:
    case CharacterPatchField.DismissUnplacedLanguage:
    case CharacterPatchField.DismissUnplacedSpell:
    case CharacterPatchField.RemoveCustomLanguage: {
      return withBuildListEdit(document, patch);
    }

    case CharacterPatchField.AddOverride:
    case CharacterPatchField.EditOverride:
    case CharacterPatchField.RemoveOverride: {
      return withOverrideEdit(document, patch, { ...authored(context), newOverrideId: inputs.newOverrideId });
    }

    case CharacterPatchField.AddCustomEffect:
    case CharacterPatchField.ToggleCustomEffect:
    case CharacterPatchField.RemoveCustomEffect: {
      return withCustomEffectEdit(document, patch, {
        ...authored(context),
        newCustomEffectId: inputs.newCustomEffectId,
      });
    }

    case CharacterPatchField.SetAppearance:
    case CharacterPatchField.SetPersonality:
    case CharacterPatchField.SetPortrait: {
      return withProse(document, patch);
    }

    default: {
      const unreachable: never = patch;
      throw new TypeError(`Unhandled document edit: ${JSON.stringify(unreachable)}`);
    }
  }
}

/** What a document edit reads besides the patch: the caller's inputs, and when the edit is made. */
export interface DocumentEditContext {
  readonly inputs: EditInputs;
  readonly now: Temporal.Instant;
}
