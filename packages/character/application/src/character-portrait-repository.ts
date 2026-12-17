import type { CharacterId } from '@pioneer/character/domain';
import type { Temporal } from '@pioneer/shared/kernel';

/** A character's portrait: the same image at two sizes, both WebP. */
export interface StoredPortrait {
  readonly full: Uint8Array;
  readonly thumb: Uint8Array;
  readonly updatedAt: Temporal.Instant;
}

/**
 * Port for characters' portraits, kept apart from the character document so a list never carries them. Adapters live
 * in `character-infrastructure`; `InMemoryCharacterPortraitRepository` is for tests.
 */
export abstract class CharacterPortraitRepository {
  public abstract read(id: CharacterId): Promise<StoredPortrait | undefined>;

  /** Stores `portrait` as the character's, replacing any earlier one. */
  public abstract save(id: CharacterId, portrait: StoredPortrait): Promise<void>;

  /** Removes the character's portrait; none stored is fine. */
  public abstract remove(id: CharacterId): Promise<void>;
}
