import { contentId, contentKey } from '@pioneer/rules/core';
import type { ContentKey, EntrySlug } from '@pioneer/rules/core';
import type { Uuid } from '@pioneer/shared/kernel';

import type { ContentPack } from './content-pack';

/**
 * One piece of content plus the pack it came from, as `ContentRegistry` holds it. Retired with `ContentPack` when
 * packs move onto the `ContentEntry` envelope (Epic 2.3).
 */
export class PackEntry<TId extends Uuid, TDefinition extends { readonly slug: EntrySlug }> {
  /** Stored identity: UUIDv5 of `key`. */
  public readonly id: TId;
  /** Readable `<pack>/<slug>`, for logs and debugging only. */
  public readonly key: ContentKey;
  public readonly pack: ContentPack;
  public readonly definition: TDefinition;

  public constructor(pack: ContentPack, definition: TDefinition, idSchema: { readonly parse: (value: Uuid) => TId }) {
    this.id = idSchema.parse(contentId(pack.id, definition.slug));
    this.key = contentKey(pack.id, definition.slug);
    this.pack = pack;
    this.definition = definition;
  }
}
