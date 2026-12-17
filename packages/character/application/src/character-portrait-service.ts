import { CharacterPatchField, PortraitStamp, PortraitVariant } from '@pioneer/character/domain';
import type { CharacterId, RemovePortraitQuery, SetPortraitBody } from '@pioneer/character/domain';
import { NotFoundError } from '@pioneer/shared/kernel';
import type { Clock, Temporal, UserId } from '@pioneer/shared/kernel';

import { mayAccessCharacter } from './character-policy';
import type { CharacterPortraitRepository } from './character-portrait-repository';
import type { CharacterRepository } from './character-repository';
import type { CharacterService, PatchedCharacter } from './character-service';

/** One stored image, ready to send. */
export interface PortraitImage {
  readonly bytes: Uint8Array;
  readonly updatedAt: Temporal.Instant;
}

/** The bytes a base64 text holds. */
function bytesOf(base64: string): Uint8Array {
  return Uint8Array.from(atob(base64), (char) => char.codePointAt(0) ?? 0);
}

/** What the portrait service reads and writes through. */
export interface PortraitServicePorts {
  readonly characters: CharacterRepository;
  readonly portraits: CharacterPortraitRepository;
  /** The audited edit that marks the character as having, or not having, a portrait. */
  readonly edits: Pick<CharacterService, 'patch'>;
  readonly clock: Clock;
}

/**
 * A character's portrait, stored apart from its document as a full image and a thumbnail. The document keeps only when
 * it was uploaded, written as the audited `SetPortrait` edit, so it bumps the version and a stale one is a conflict.
 * Only the owner reads or edits it; anyone else gets the same 404 as for a missing character.
 */
export class CharacterPortraitService {
  readonly #characters: CharacterRepository;
  readonly #portraits: CharacterPortraitRepository;
  readonly #edits: Pick<CharacterService, 'patch'>;
  readonly #clock: Clock;

  public constructor(ports: PortraitServicePorts) {
    this.#characters = ports.characters;
    this.#portraits = ports.portraits;
    this.#edits = ports.edits;
    this.#clock = ports.clock;
  }

  /** The character's image at the size asked for; 404 when it has no portrait. */
  public async image(actor: UserId, id: CharacterId, variant: PortraitVariant): Promise<PortraitImage> {
    await this.#assertAccess(actor, id);
    const stored = await this.#portraits.read(id);

    if (stored === undefined) {
      throw new NotFoundError('Portrait', id);
    }

    return { bytes: variant === PortraitVariant.Full ? stored.full : stored.thumb, updatedAt: stored.updatedAt };
  }

  /** Marks the character as having a portrait, then stores both images; a stale version stores nothing. */
  public async set(
    actor: UserId,
    id: CharacterId,
    { expectedVersion, full, thumb }: SetPortraitBody,
  ): Promise<PatchedCharacter> {
    await this.#assertAccess(actor, id);
    const now = this.#clock.now();

    const patched = await this.#edits.patch(actor, id, {
      expectedVersion,
      patch: { field: CharacterPatchField.SetPortrait, value: PortraitStamp.parse(now.epochMilliseconds) },
    });

    await this.#portraits.save(id, { full: bytesOf(full), thumb: bytesOf(thumb), updatedAt: now });

    return patched;
  }

  /** Marks the character as having none, then drops the images. */
  public async remove(
    actor: UserId,
    id: CharacterId,
    { expectedVersion }: RemovePortraitQuery,
  ): Promise<PatchedCharacter> {
    await this.#assertAccess(actor, id);

    const patched = await this.#edits.patch(actor, id, {
      expectedVersion,
      patch: { field: CharacterPatchField.SetPortrait },
    });

    await this.#portraits.remove(id);

    return patched;
  }

  async #assertAccess(actor: UserId, id: CharacterId): Promise<void> {
    const ownerId = await this.#characters.findOwner(id);

    if (ownerId === undefined || !mayAccessCharacter(actor, { ownerId })) {
      throw new NotFoundError('Character', id);
    }
  }
}
