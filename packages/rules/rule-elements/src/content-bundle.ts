import {
  ContentId,
  ContentKindSchema,
  ContentPackId,
  ContentText,
  jsonEntries,
  PackId,
  RichText,
} from '@pioneer/rules/core';
import type { JsonValue } from '@pioneer/rules/core';
import {
  ContentLocale,
  Endpoint,
  HttpMethod,
  NoBody,
  NoParams,
  NoQuery,
  SOURCE_CONTENT_LOCALE,
} from '@pioneer/shared/kernel';
import * as z from 'zod';

import type { ContentPack } from './content-pack';
import { ContentPackFile, contentPackFromTrustedContents } from './content-pack-file';
import type { ContentEntry } from './typed-content-entry';

/** JSON text written so equal values give equal text, whatever order their keys were written in. */
export const CanonicalJson = z.string().brand<'CanonicalJson'>();

export type CanonicalJson = z.infer<typeof CanonicalJson>;

/** `value` with every object's keys sorted. */
function sortKeys(value: JsonValue): JsonValue {
  if (Array.isArray(value)) {
    return value.map((item: JsonValue) => sortKeys(item));
  }

  const fields = jsonEntries(value);

  if (fields !== undefined) {
    return Object.fromEntries(
      fields.toSorted(([left], [right]) => (left < right ? -1 : 1)).map(([key, item]) => [key, sortKeys(item)]),
    );
  }

  return value;
}

/** `value` as JSON with every object's keys sorted: what content and bundle hashes are taken over. */
export function canonicalJson(value: JsonValue): CanonicalJson {
  return CanonicalJson.parse(JSON.stringify(sortKeys(value)));
}

/** The start of SHA-256, as hex, of a bundle's canonical JSON: what makes its file name change with its contents. */
export const BundleHash = z
  .string()
  .regex(/^[\da-f]{16}$/u)
  .brand<'BundleHash'>();

export type BundleHash = z.infer<typeof BundleHash>;

/**
 * A bundle's file name within its pack (content-model.md, "Delivery to the browser"): `pack.<hash>.json` for the
 * pack's `pack.json`, `<kind>.mech.<hash>.json` for a kind's mechanics, `<kind>.names.<locale>.<hash>.json` for its
 * names and `<kind>.desc.<locale>.<shard>.<hash>.json` for one shard of its descriptions.
 */
export const BundleFile = z
  .string()
  .regex(/^(?:pack|[a-z-]+\.(?:mech|names\.[a-z]{2,3}|desc\.[a-z]{2,3}\.[\da-f]))\.[\da-f]{16}\.json$/u)
  .brand<'BundleFile'>();

export type BundleFile = z.infer<typeof BundleFile>;

/**
 * The locale a bundle's text is in: the one its name carries, or the source locale for a bundle with none (`pack.json`
 * and mechanics are the same in every locale).
 */
export function bundleLocale(file: BundleFile): ContentLocale {
  const locale = /\.(?:names|desc)\.(?<locale>[a-z]{2,3})\./u.exec(file)?.groups?.['locale'];

  return locale === undefined ? SOURCE_CONTENT_LOCALE : ContentLocale.parse(locale);
}

/** A bundle's size in bytes, as served. */
export const ByteCount = z.number().int().nonnegative().brand<'ByteCount'>();

export type ByteCount = z.infer<typeof ByteCount>;

/** Where a bundle is kept: `<pack>/<file>`, as its URL ends and as the browser caches it. */
export const BundlePath = z.string().brand<'BundlePath'>();

export type BundlePath = z.infer<typeof BundlePath>;

export function bundlePath(pack: PackId, file: BundleFile): BundlePath {
  return BundlePath.parse(`${pack}/${file}`);
}

/** A bundle's `ETag`: its hash, quoted, as it is already in its file name. */
export const BundleEtag = z.string().brand<'BundleEtag'>();

export type BundleEtag = z.infer<typeof BundleEtag>;

export function bundleEtag(file: BundleFile): BundleEtag {
  // `<name>.<hash>.json`: the hash is the segment before the extension.
  const [, hash] = file.split('.').toReversed();

  return BundleEtag.parse(`"${hash ?? file}"`);
}

/**
 * A bundle's contents as served: plain JSON, read by the schema its file name calls for. Not checked on the way in:
 * the server built it from checked entries and a bundle is immutable, so walking a megabyte of JSON to confirm it
 * would only cost the main thread time.
 */
export const BundleBody = z.custom<z.core.util.JSONType>(() => true);

export type BundleBody = z.infer<typeof BundleBody>;

/**
 * Which descriptions of a kind a bundle holds: the first hex digit of the entry's id. A kind's descriptions are many
 * and long, so they are fetched a shard at a time, when an entry is opened.
 */
export const DescriptionShard = z
  .string()
  .regex(/^[\da-f]$/u)
  .brand<'DescriptionShard'>();

export type DescriptionShard = z.infer<typeof DescriptionShard>;

/** The shard that holds `id`'s description. */
export function descriptionShard(id: ContentId): DescriptionShard {
  return DescriptionShard.parse(id.slice(0, 1).toLowerCase());
}

/** One shard of a kind's descriptions, in the locale of the manifest that names it. */
export const DescriptionBundle = z.strictObject({ shard: DescriptionShard, file: BundleFile });

export type DescriptionBundle = z.infer<typeof DescriptionBundle>;

/**
 * The bundles of one kind in a pack. Mechanics never depend on locale; names and descriptions are in the manifest's
 * locale. `descriptions` has a shard for each id prefix that has an entry with a description.
 */
export const KindBundles = z.strictObject({
  kind: ContentKindSchema,
  mechanics: BundleFile,
  names: BundleFile,
  descriptions: z.array(DescriptionBundle).readonly(),
});

export type KindBundles = z.infer<typeof KindBundles>;

/**
 * One pack's bundles: its `pack.json`, then a kind's bundles for each kind it has entries of. `sizes` is the byte
 * size of each file named here; it is optional so a manifest an older build kept in the browser still reads.
 */
export const PackBundles = z.strictObject({
  id: PackId,
  file: BundleFile,
  kinds: z.array(KindBundles).readonly(),
  sizes: z.record(BundleFile, ByteCount).optional(),
});

export type PackBundles = z.infer<typeof PackBundles>;

/** Every official pack's current bundles, in registration order. Short-lived; the bundles it names never change. */
export const ContentManifest = z.strictObject({ packs: z.array(PackBundles).readonly() });

export type ContentManifest = z.infer<typeof ContentManifest>;

/** Names of a kind's entries, by id, in the bundle's locale; one it has no translation of is the source's, `untranslated`. */
const NamesBundle = z.record(
  ContentId,
  z.strictObject({ name: ContentText, untranslated: z.literal(true).optional() }),
);

export type NamesBundle = z.infer<typeof NamesBundle>;

/** One shard's descriptions, by id, in the bundle's locale; one it has no translation of is the source's, `untranslated`. */
const DescriptionsBundle = z.record(
  ContentId,
  z.strictObject({ text: RichText, untranslated: z.literal(true).optional() }),
);

/** The locale a manifest is asked for: names and descriptions come in it, with source-locale fallback. */
export const ManifestQuery = z.strictObject({ locale: ContentLocale.default(SOURCE_CONTENT_LOCALE) });

export type ManifestQuery = z.output<typeof ManifestQuery>;

/** A kind's mechanics: its entries without names or descriptions, each read once its name is added back. */
const MechanicsBundle = z.array(z.looseObject({ id: ContentId })).readonly();

const BundleParams = z.object({ pack: PackId, file: BundleFile });

/**
 * Official content for the browser, public as ADR-0007 requires. The manifest is short-lived; a bundle is immutable
 * and a file that is not current is a 404.
 */
export const ContentContract = {
  manifest: new Endpoint({
    method: HttpMethod.Get,
    path: '/content/manifest',
    params: NoParams,
    query: ManifestQuery,
    body: NoBody,
    response: ContentManifest,
  }),
  bundle: new Endpoint({
    method: HttpMethod.Get,
    path: '/content/bundles/:pack/:file',
    params: BundleParams,
    query: NoQuery,
    body: NoBody,
    response: BundleBody,
  }),
} as const;

/** The homebrew packs whose bundles are asked for. */
export const HomebrewManifestRequest = z.strictObject({
  packs: z.array(ContentPackId).readonly(),
  locale: ContentLocale.default(SOURCE_CONTENT_LOCALE),
});

export type HomebrewManifestRequest = z.infer<typeof HomebrewManifestRequest>;

/**
 * Homebrew content for the browser, for a signed-in user. Unlike official content it is not public (ADR-0007): the
 * manifest lists, of the packs asked for (a character's or a campaign's), the ones the user may read and the packs they
 * extend; a pack the user may not read is left out, and its bundle is a 404, the same as a missing one. Responses are
 * `private`, so no shared cache keeps them.
 */
export const HomebrewContentContract = {
  manifest: new Endpoint({
    method: HttpMethod.Post,
    path: '/content/homebrew/manifest',
    params: NoParams,
    query: NoQuery,
    body: HomebrewManifestRequest,
    response: ContentManifest,
  }),
  bundle: new Endpoint({
    method: HttpMethod.Get,
    path: '/content/homebrew/bundles/:pack/:file',
    params: BundleParams,
    query: NoQuery,
    body: NoBody,
    response: BundleBody,
  }),
} as const;

/** A kind's bundles as fetched, before they are read. */
export interface FetchedKind {
  readonly mechanics: unknown;
  readonly names: unknown;
}

/**
 * A kind's entries from its fetched bundles, put back together and read as the `ContentEntry`s the server checked
 * when it built them. A bundle is immutable and public, so it is not checked again here: that was most of the time
 * a sheet spent opening. An entry with no name is still an error, since the files no longer agree.
 */
export function entriesFromBundles(kind: FetchedKind): ReadonlyArray<ContentEntry> {
  // SAFETY: the server checked this bundle when it built it, and a bundle is immutable and public.
  // So its names have this shape.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- server-checked, immutable bundle (see above)
  const names = kind.names as NamesBundle;
  // SAFETY: the server checked this bundle when it built it, and a bundle is immutable and public.
  // So its mechanics have this shape.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- server-checked, immutable bundle (see above)
  const mechanics = kind.mechanics as z.output<typeof MechanicsBundle>;

  // SAFETY: the server checked each assembled entry when it built the bundles, so they are valid entries.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- server-checked, immutable bundle (see above)
  return mechanics.map((entry) => entryFromBundles(entry, names) as ContentEntry);
}

/** An entry as it is put back together, before it is read as a `ContentEntry`. */
interface AssembledEntry {
  readonly id: ContentId;
  readonly name: ContentText;
  readonly description: ReadonlyArray<unknown>;
}

/** An entry put back together from its kind's bundles. Descriptions come with their own bundles (`descriptionFromBundle`). */
function entryFromBundles(mechanicsEntry: { readonly id: ContentId }, entryNames: NamesBundle): AssembledEntry {
  const named = entryNames[mechanicsEntry.id];

  if (named === undefined) {
    throw new Error(`No name for content entry ${mechanicsEntry.id}`);
  }

  return { ...mechanicsEntry, name: named.name, description: [] };
}

/**
 * The `ContentPack` a pack's bundles describe, with just the kinds fetched: each entry is checked as a
 * `ContentEntry` once its name is added back, then filed as `contentPackFromFiles` does. An entry has no description.
 */
export function contentPackFromBundles(packFile: JsonValue, kinds: ReadonlyArray<FetchedKind>): ContentPack {
  return contentPackFromKindEntries(
    packFile,
    kinds.map((kind) => entriesFromBundles(kind)),
  );
}

/**
 * `contentPackFromBundles` over kinds already read (`entriesFromBundles`), one list of entries per kind. Packs built
 * from the same lists share their entry objects.
 */
export function contentPackFromKindEntries(
  packFile: JsonValue,
  kinds: ReadonlyArray<ReadonlyArray<ContentEntry>>,
): ContentPack {
  return contentPackFromTrustedContents({ file: ContentPackFile.parse(packFile), entries: kinds.flat() });
}

/** An entry's description as a shard holds it: the text, and whether it is the source locale's for want of a translation. */
export interface LocalisedDescription {
  readonly text: RichText;
  readonly untranslated: boolean;
}

/** `id`'s description in a fetched description shard, or undefined when the entry has none. */
export function descriptionFromBundle(shard: JsonValue, id: ContentId): LocalisedDescription | undefined {
  const held = DescriptionsBundle.parse(shard)[id];

  return held === undefined ? undefined : { text: held.text, untranslated: held.untranslated === true };
}
