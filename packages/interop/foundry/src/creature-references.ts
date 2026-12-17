import type { ContentId, ContentKind } from '@pioneer/rules/sdk';
import * as z from 'zod';

import type { Embedded } from './creature-embedded';
import { resolveSlug, resolveUuid } from './entry-references';
import { asciiNameSlug } from './foundry-slug';
import { KindDataGapReason, report } from './kind-data-gaps';
import type { KindInput } from './kind-data-gaps';

const TEXT_MAX = 500;

const Text = z.string().max(TEXT_MAX).nullish();
const Stats = z.looseObject({ compendiumSource: Text });
const CoreFlags = z.looseObject({ sourceId: Text });
const Flags = z.looseObject({ core: CoreFlags.nullish() });
const Publication = z.looseObject({ title: Text });
const System = z.looseObject({ slug: Text, publication: Publication.nullish() });
const Provenance = z.looseObject({ _stats: Stats.nullish(), flags: Flags.nullish(), system: System.nullish() });

/** A scroll or wand of a spell, or a weapon with its runes in its name: built from a base and a spell, not looked up. */
const GENERATED_ITEM_NAMES = [/^(?:scroll|wand) of /iu, /^\+\d+ /u];

/** An item copied from another creature's stat block, which no entry is for. */
const COPIED_FROM_ACTOR = /\.Actor\./u;

const TRAILING_NOTE = /\s*\([^()]*\)\s*$/u;

/** A name with every trailing parenthesised note removed. */
export function bareName(name: string): string {
  let bare = name.trim();

  while (TRAILING_NOTE.test(bare)) {
    bare = bare.replace(TRAILING_NOTE, '');
  }

  return bare;
}

interface Origin {
  readonly source: string | undefined;
  readonly slug: string | undefined;
  readonly book: string | undefined;
}

function textOf(value: string | null | undefined): string | undefined {
  return value === null || value === '' ? undefined : value;
}

const NO_ORIGIN: Origin = { source: undefined, slug: undefined, book: undefined };

function originOf(item: Embedded): Origin {
  const parsed = Provenance.safeParse(item);

  if (!parsed.success) {
    return NO_ORIGIN;
  }

  const { _stats: stats, flags, system } = parsed.data;

  return {
    source: textOf(stats?.compendiumSource ?? flags?.core?.sourceId),
    slug: textOf(system?.slug),
    book: textOf(system?.publication?.title),
  };
}

/** The entry an embedded item of `kind` stands for: by its source UUID, then its Foundry slug, then its bare name. */
export function resolveEmbedded(item: Embedded, kind: ContentKind, input: KindInput): ContentId | undefined {
  const { source, slug } = originOf(item);
  const bySource = source === undefined ? undefined : resolveUuid(input.references, source);

  if (bySource !== undefined) {
    return bySource;
  }

  const slugs = [...(slug === undefined ? [] : [slug]), asciiNameSlug(bareName(item.name)), asciiNameSlug(item.name)];

  for (const each of slugs) {
    const found = resolveSlug(input.references, kind, each);

    if (found !== undefined) {
      return found;
    }
  }

  return undefined;
}

/** Reports an embedded item no entry has, with why: generated, from a book with no pack, or the creature's own. */
export function reportUnresolved(item: Embedded, field: string, input: KindInput): void {
  const { source, book } = originOf(item);
  const generated = GENERATED_ITEM_NAMES.some((pattern) => pattern.test(item.name));

  if (generated) {
    report(input.log, { reason: KindDataGapReason.GeneratedItem, field, raw: item.name });
  } else if (source === undefined || COPIED_FROM_ACTOR.test(source)) {
    report(input.log, { reason: KindDataGapReason.CustomItem, field, raw: item.name });
  } else {
    report(input.log, {
      reason: KindDataGapReason.UnregisteredBook,
      field,
      raw: { name: item.name, book: book ?? source },
    });
  }
}
