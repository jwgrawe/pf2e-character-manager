import type { CharacterId } from '@pioneer/character/domain';

import { CharacterPortraitRepository } from './character-portrait-repository';
import type { StoredPortrait } from './character-portrait-repository';

/** Repository adapter for tests and local experiments. */
export class InMemoryCharacterPortraitRepository extends CharacterPortraitRepository {
  readonly #portraits = new Map<CharacterId, StoredPortrait>();

  public override async read(id: CharacterId): Promise<StoredPortrait | undefined> {
    return this.#portraits.get(id);
  }

  public override async save(id: CharacterId, portrait: StoredPortrait): Promise<void> {
    this.#portraits.set(id, portrait);
  }

  public override async remove(id: CharacterId): Promise<void> {
    this.#portraits.delete(id);
  }
}
