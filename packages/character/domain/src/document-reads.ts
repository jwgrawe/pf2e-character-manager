import type { Level } from '@pioneer/rules/sdk';

import type { CharacterDocument } from './character-document';
import type { SlotContent } from './slot-reads';

/**
 * Reads of a character document kept per content and document. Neither is ever changed in place (an edit makes a new
 * document), so reading the same pair again gives the same answer: the builder's slot list, level timeline and feat
 * slots each ask for the character's slots, and now share one read. Entries go with their document or content.
 */
export class DocumentReads<TValue> {
  readonly #byContent = new WeakMap<SlotContent, WeakMap<CharacterDocument, TValue>>();

  /** The value `read` gives for `document` and `content`, read once. */
  public of(document: CharacterDocument, content: SlotContent, read: () => TValue): TValue {
    const byDocument = this.#byContent.get(content) ?? new WeakMap<CharacterDocument, TValue>();
    this.#byContent.set(content, byDocument);

    if (byDocument.has(document)) {
      return byDocument.get(document) as TValue;
    }

    const value = read();
    byDocument.set(document, value);

    return value;
  }
}

/** `DocumentReads` of a value read at a level: one per level asked. */
export class DocumentReadsAt<TValue> {
  readonly #reads = new DocumentReads<Map<Level, TValue>>();

  /** The value `read` gives for `document` and `content` at `at`, read once. */
  public of(document: CharacterDocument, content: SlotContent, at: Level, read: () => TValue): TValue {
    const byLevel = this.#reads.of(document, content, () => new Map<Level, TValue>());

    if (byLevel.has(at)) {
      return byLevel.get(at) as TValue;
    }

    const value = read();
    byLevel.set(at, value);

    return value;
  }
}
