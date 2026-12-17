/**
 * The companions the build itself gives, listed beside the player's own companion entries (ADR 0013): a summoner's
 * eidolon, named by its type. Their stat blocks are not computed (engine backlog S1); the entry says so.
 */
import { characterGrants } from '@pioneer/character/domain';
import type { CharacterDocument, SlotContent } from '@pioneer/character/domain';

export interface BuildCompanionView {
  /** The entry that gives it, so the list has a stable key. */
  readonly id: string;
  readonly kind: 'eidolon';
  readonly name: string;
  readonly text: string;
}

/** The roll option a summoner's eidolon type sets as a class feature (`item:tag:summoner-eidolon` in a `ChoiceSet`). */
const EIDOLON_TAG = 'tag:summoner-eidolon';

/** The eidolon types in the character's effective set (the class's or a Summoner Dedication's), each once. */
export function buildCompanionViews(document: CharacterDocument, slots: SlotContent): Array<BuildCompanionView> {
  const seen = new Set<string>();

  return characterGrants(document, slots).items.flatMap(({ entry }): Array<BuildCompanionView> => {
    const id = String(entry.id);

    if (seen.has(id) || !entry.rollOptions.some((option) => String(option) === EIDOLON_TAG)) {
      return [];
    }

    seen.add(id);

    return [
      {
        id,
        kind: 'eidolon',
        name: String(entry.name),
        text: 'Your eidolon. Its statistics are not computed yet; keep them in a companion entry or your notes.',
      },
    ];
  });
}
