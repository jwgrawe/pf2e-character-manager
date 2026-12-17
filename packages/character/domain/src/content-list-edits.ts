import type { ContentListPatch } from './build-grant-patch';
import type { CharacterDocument } from './character-document';
import { CharacterPatchField } from './character-patch';

/** `list` with `id` at the end unless it is listed already. */
function listing<Id>(list: ReadonlyArray<Id>, id: Id): ReadonlyArray<Id> {
  return list.includes(id) ? list : [...list, id];
}

/** `list` without `id`. */
function unlisting<Id>(list: ReadonlyArray<Id>, id: Id): ReadonlyArray<Id> {
  return list.filter((each) => each !== id);
}

/**
 * The document with the boons or the known rituals changed by `patch`: an addition goes at the end unless listed, so
 * adding twice keeps the order, and a removal of what is not listed changes nothing.
 */
export function withContentListEdit(document: CharacterDocument, patch: ContentListPatch): CharacterDocument {
  const { build } = document;

  switch (patch.field) {
    case CharacterPatchField.AddBoon: {
      return { ...document, build: { ...build, boons: listing(build.boons, patch.boon) } };
    }

    case CharacterPatchField.RemoveBoon: {
      return { ...document, build: { ...build, boons: unlisting(build.boons, patch.boon) } };
    }

    case CharacterPatchField.AddRitual: {
      return { ...document, build: { ...build, rituals: listing(build.rituals, patch.ritual) } };
    }

    case CharacterPatchField.RemoveRitual: {
      return { ...document, build: { ...build, rituals: unlisting(build.rituals, patch.ritual) } };
    }

    default: {
      const unreachable: never = patch;
      throw new TypeError(`Unhandled content list edit: ${JSON.stringify(unreachable)}`);
    }
  }
}
