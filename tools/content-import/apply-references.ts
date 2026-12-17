/**
 * The pure part of `--apply-references <field>[,<field>...]` (ADR-0031): a committed entry whose backlog lists an
 * `unresolved-reference` gap on a data field of those named takes the reference the import now resolves for it, and the
 * gap leaves the backlog. A field the entry already holds stays as committed, and so does everything else. With
 * `archetype`, the archetypes the import now builds join the pack too (their feats' references point at them).
 */
import { BacklogGapType, BacklogItemType, KindDataGapReason } from '@pioneer/interop/foundry';
import type { BacklogItem } from '@pioneer/interop/foundry';

type JsonRecord = Readonly<Record<string, unknown>>;

/**
 * The fields `--apply-references` can fill: the references of a feat to its archetype, of a heritage to its ancestry and
 * of a deity to the spells it grants (a gap per rank, `spells.3`).
 */
export const REFERENCE_FIELDS: ReadonlySet<string> = new Set(['archetype', 'ancestry', 'spells']);

const RANKED_GAP = /^(?<base>[a-z]+)\.(?<rank>\d+)$/u;

/** The field a gap is filled under: `spells` for `spells.3`, else the gap's own field. */
function fillField(gapField: string): string {
  return RANKED_GAP.exec(gapField)?.groups?.['base'] ?? gapField;
}

/** The fields to fill, by the slug of the entry whose backlog lists them. */
export type WantedReferences = ReadonlyMap<string, ReadonlySet<string>>;

function isRecord(node: unknown): node is JsonRecord {
  return typeof node === 'object' && node !== null && !Array.isArray(node);
}

/** The key of one filled gap. */
function gapKey(slug: string, field: string): string {
  return `${slug}|${field}`;
}

/** The fields of `fields` each entry of `pack` has an unresolved reference gap on. */
export function wantedReferences(
  backlog: ReadonlyArray<BacklogItem>,
  pack: string,
  fields: ReadonlySet<string>,
): WantedReferences {
  const wanted = backlog.flatMap((item) => {
    if (item.type !== BacklogItemType.Entry || item.pack !== pack || item.leftOut !== undefined) {
      return [];
    }

    const named = item.gaps.flatMap((gap) =>
      gap.type === BacklogGapType.Field &&
      gap.reason === KindDataGapReason.UnresolvedReference &&
      fields.has(fillField(gap.field))
        ? [gap.field]
        : [],
    );

    return named.length > 0 ? [[item.slug, new Set(named)] as const] : [];
  });

  return new Map(wanted);
}

/** A kind file after the merge, and the gaps (`slug|field`) it answered. */
export interface ReferenceMerge {
  readonly entries: ReadonlyArray<unknown>;
  readonly filled: ReadonlyArray<string>;
}

interface RankedSpell {
  readonly rank: number;
}

function isRankedSpell(node: unknown): node is RankedSpell {
  return isRecord(node) && typeof node['rank'] === 'number';
}

function rankedList(node: unknown): ReadonlyArray<RankedSpell> {
  return Array.isArray(node) ? node.filter((each) => isRankedSpell(each)) : [];
}

/** The data of an entry after its wanted fields are taken, and the gaps taken. */
interface FilledData {
  readonly data: JsonRecord;
  readonly taken: ReadonlyArray<string>;
}

/** `held` with the import's spell of the ranked gap `field` (`spells.3`) added in rank order; `held` itself when the list already has that rank, which answers the gap. */
function withRankedSpell(held: JsonRecord, incoming: JsonRecord, field: string): JsonRecord | undefined {
  const ranked = RANKED_GAP.exec(field)?.groups;
  const base = ranked?.['base'] ?? field;
  const rank = Number(ranked?.['rank']);
  const have = rankedList(held[base]);
  const fresh = rankedList(incoming[base]).find((each) => each.rank === rank);

  if (have.some((each) => each.rank === rank)) {
    return held;
  }

  return fresh === undefined
    ? undefined
    : { ...held, [base]: [...have, fresh].toSorted((left, right) => left.rank - right.rank) };
}

/** `held` with `field` set to the import's, when the entry lacks it and the import has it. */
function withPlainField(held: JsonRecord, incoming: JsonRecord, field: string): JsonRecord | undefined {
  return held[field] === undefined && incoming[field] !== undefined ? { ...held, [field]: incoming[field] } : undefined;
}

/**
 * `held` with each wanted field it lacks taken from `incoming`, and the gaps taken. A ranked gap (`spells.3`) takes the
 * import's spell of that rank into the held list, in rank order, when the list has none of that rank.
 */
function filledData(held: JsonRecord, incoming: JsonRecord, fields: ReadonlySet<string>): FilledData {
  let data = held;
  const taken: Array<string> = [];

  for (const field of fields) {
    const next = RANKED_GAP.test(field)
      ? withRankedSpell(data, incoming, field)
      : withPlainField(data, incoming, field);

    if (next !== undefined) {
      data = next;
      taken.push(field);
    }
  }

  return { data, taken };
}

/**
 * `entries` with each wanted field the entry lacks set to the import's `data` of the same slug, when the import has it.
 * `fresh` is the import's `data` by slug.
 */
export function withFilledReferences(
  entries: ReadonlyArray<unknown>,
  fresh: ReadonlyMap<string, unknown>,
  wanted: WantedReferences,
): ReferenceMerge {
  const filled: Array<string> = [];

  const merged = entries.map((entry) => {
    const slug = isRecord(entry) ? String(entry['slug']) : '';
    const fields = wanted.get(slug);
    const held = isRecord(entry) ? entry['data'] : undefined;
    const incoming = fresh.get(slug);

    if (!isRecord(entry) || fields === undefined || !isRecord(held) || !isRecord(incoming)) {
      return entry;
    }

    const { data, taken } = filledData(held, incoming, fields);

    for (const field of taken) {
      filled.push(gapKey(slug, field));
    }

    return taken.length === 0 ? entry : { ...entry, data };
  });

  return { entries: merged, filled };
}

/** `backlog` without the gaps answered; an entry left with no gap and not left out leaves it too. */
export function withoutFilledGaps(
  backlog: ReadonlyArray<BacklogItem>,
  pack: string,
  filled: ReadonlySet<string>,
): ReadonlyArray<BacklogItem> {
  return backlog.flatMap((item) => {
    if (item.type !== BacklogItemType.Entry || item.pack !== pack) {
      return [item];
    }

    const gaps = item.gaps.filter(
      (gap) => !(gap.type === BacklogGapType.Field && filled.has(gapKey(item.slug, gap.field))),
    );

    if (gaps.length === item.gaps.length) {
      return [item];
    }

    return gaps.length === 0 && item.leftOut === undefined ? [] : [{ ...item, gaps }];
  });
}

/** The archetype entries of `fresh` (of `pack`) the pack lacks by slug. */
export function newArchetypes<Entry extends { readonly pack: string; readonly kind: string; readonly slug: string }>(
  fresh: ReadonlyArray<Entry>,
  pack: string,
  committed: ReadonlyArray<{ readonly slug: string }>,
): ReadonlyArray<Entry> {
  const have = new Set(committed.map(({ slug }) => slug));

  return fresh.filter((entry) => entry.pack === pack && entry.kind === 'archetype' && !have.has(entry.slug));
}

/** The archetypes by the lowercased name of their dedication feat, each name with every archetype it could mean. */
export type DedicationArchetypes = ReadonlyMap<string, ReadonlySet<string>>;

function textOf(node: unknown): string {
  if (Array.isArray(node)) {
    return node.map((child) => textOf(child)).join(' ');
  }

  if (!isRecord(node)) {
    return '';
  }

  return typeof node['text'] === 'string' ? node['text'] : textOf(node['content']) + textOf(node['items']);
}

/**
 * The archetype of each dedication feat, across the committed packs: `feats` and `archetypes` are the entries of every
 * pack. A name a legacy book and a remastered one both claim (a reprint) keeps the remastered archetypes (those of the
 * `remastered` packs); a name two archetypes of the same edition claim keeps both, so a lookup can tell it is ambiguous.
 */
export function dedicationArchetypes(
  feats: ReadonlyArray<unknown>,
  archetypes: ReadonlyArray<unknown>,
  remastered: ReadonlySet<string>,
): DedicationArchetypes {
  const names = new Map(
    feats.flatMap((feat) =>
      isRecord(feat) && typeof feat['id'] === 'string' && typeof feat['name'] === 'string'
        ? [[feat['id'], feat['name'].toLowerCase()] as const]
        : [],
    ),
  );

  const found = new Map<string, Map<string, string>>();

  for (const archetype of archetypes) {
    const data = isRecord(archetype) ? archetype['data'] : undefined;
    const dedication = isRecord(data) ? data['dedication'] : undefined;
    const name = typeof dedication === 'string' ? names.get(dedication) : undefined;

    if (name !== undefined && isRecord(archetype) && typeof archetype['id'] === 'string') {
      found.set(name, new Map([...(found.get(name) ?? []), [archetype['id'], String(archetype['pack'])]]));
    }
  }

  return new Map(
    [...found].map(([name, claims]) => {
      const remasteredClaims = [...claims].filter(([, pack]) => remastered.has(pack));
      const kept = remasteredClaims.length > 0 ? remasteredClaims : [...claims];

      return [name, new Set(kept.map(([id]) => id))];
    }),
  );
}

const WORD = /[\p{L}\p{N}]/u;

/** `text` with each occurrence of `name` that is not part of a longer word replaced by a space. */
function withoutWholeName(text: string, name: string): string {
  const parts: Array<string> = [];
  let from = 0;
  let at = text.indexOf(name, from);

  while (at >= 0) {
    const end = at + name.length;
    const whole = !WORD.test(text.charAt(at - 1)) && !WORD.test(text.charAt(end));

    parts.push(text.slice(from, at), whole ? ' ' : name);
    from = end;
    at = text.indexOf(name, from);
  }

  return parts.join('') + text.slice(from);
}

/**
 * The one archetype whose dedication the prerequisites of `data` name. None when they name no dedication, several
 * archetypes' (or one two archetypes claim), or a dedication no pack holds. A longer name is matched before one it contains.
 */
function archetypeOfDedication(data: JsonRecord, dedications: DedicationArchetypes): string | undefined {
  const names = [...dedications.keys()].toSorted((left, right) => right.length - left.length);
  const archetypes = new Set<string>();
  let rest = textOf(data['prerequisites']).toLowerCase();

  for (const name of names) {
    const left = withoutWholeName(rest, name);

    if (left !== rest) {
      rest = left;

      for (const archetype of dedications.get(name) ?? []) {
        archetypes.add(archetype);
      }
    }
  }

  const [only] = archetypes;

  return archetypes.size === 1 && !rest.includes('dedication') ? only : undefined;
}

/** A kind file after the dedication lookup: the merge, and the feats (slugs) whose dedication gave no archetype. */
export interface DedicationMerge extends ReferenceMerge {
  readonly unresolved: ReadonlyArray<string>;
}

/**
 * `entries` with each wanted `archetype` an entry still lacks set to the archetype of the dedication its prerequisites
 * name, looked up across packs. The gaps it answers are in `filled`, those it cannot in `unresolved` (slugs).
 */
export function withDedicationArchetypes(
  entries: ReadonlyArray<unknown>,
  wanted: WantedReferences,
  dedications: DedicationArchetypes,
): DedicationMerge {
  const filled: Array<string> = [];
  const unresolved: Array<string> = [];

  const merged = entries.map((entry) => {
    const slug = isRecord(entry) ? String(entry['slug']) : '';
    const held = isRecord(entry) ? entry['data'] : undefined;

    if (
      !isRecord(entry) ||
      wanted.get(slug)?.has('archetype') !== true ||
      !isRecord(held) ||
      held['archetype'] !== undefined
    ) {
      return entry;
    }

    const archetype = archetypeOfDedication(held, dedications);

    if (archetype === undefined) {
      unresolved.push(slug);

      return entry;
    }

    filled.push(gapKey(slug, 'archetype'));

    return { ...entry, data: { ...held, archetype } };
  });

  return { entries: merged, filled, unresolved };
}
