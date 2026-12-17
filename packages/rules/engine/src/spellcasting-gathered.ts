import { RuleElementKey } from '@pioneer/rules/rule-elements';
import type {
  FocusPoolElement,
  FocusSpellsElement,
  GrantedSpell,
  InnateSpellsElement,
  ListSpellsElement,
  PoolSpellsElement,
  RuleElement,
  RuleSlug,
} from '@pioneer/rules/rule-elements';
import type { ContentId, MagicTradition, Slug } from '@pioneer/rules/sdk';

import { addDeityRepertoire, addGrantedSpells, addRepertoireCount, freshSpells } from './spellcasting-granted-spells';
import type { DeityRepertoire } from './spellcasting-granted-spells';
import type { EntryInPlay, PlacedSlots, RankSlots } from './spellcasting-in-play';

/** What the rules in play give, by entry slug, as `spellcastingInPlay` reads them. */
export interface Gathered {
  readonly entries: Map<Slug, EntryInPlay>;
  readonly slots: Map<Slug, Array<PlacedSlots>>;
  readonly poolSpells: Map<Slug, Map<RuleSlug, Array<ContentId>>>;
  /** The entries a `DeitySpells` element names. */
  readonly deitySpells: Set<Slug>;
  /** The `ListSpells` elements that hold, in order: each names an entry, or a tradition (F1). */
  readonly listSpells: Array<ListSpellsElement>;
  /** The entries a `SignatureSpells` element names. */
  readonly signatures: Set<Slug>;
  /** The entries a `SignatureSpells` element with `every` names: all their repertoire spells are signature spells. */
  readonly everySignature: Set<Slug>;
  /** The spells the `FocusSpells` elements give, by the entry they name. */
  readonly focusSpells: Map<Slug, Array<ContentId>>;
  /** The Focus Points the `FocusPool` elements add, by the entry they name. */
  readonly focusPool: Map<Slug, number>;
  /** The spells the `InnateSpells` elements give, by the entry they name. */
  readonly innateSpells: Map<Slug, Array<GrantedSpell>>;
  /** The spells the `RepertoireSpells` elements give, by the entry they name. */
  readonly grantedSpells: Map<Slug, Array<GrantedSpell>>;
  /** The counts the `RepertoireCount` elements give, by the entry they name. */
  readonly repertoireCounts: Map<Slug, Array<RankSlots>>;
  /** The deity spells the `RepertoireDeitySpells` elements let an entry add, by the entry they name. */
  readonly deityRepertoire: Map<Slug, Array<DeityRepertoire>>;
}

/** The ids of `spells` that `known` lacks, in order. */
function freshIds(known: ReadonlyArray<ContentId>, spells: ReadonlyArray<ContentId>): ReadonlyArray<ContentId> {
  const held = new Set(known);

  return spells.filter((spell) => !held.has(spell));
}

/** Adds `spells` to what `pool` of `entry` takes, each spell once. */
function addPoolSpells({ poolSpells }: Gathered, { entry, pool, spells }: PoolSpellsElement): void {
  const pools = poolSpells.get(entry) ?? new Map<RuleSlug, Array<ContentId>>();
  const taken = pools.get(pool) ?? [];
  pools.set(pool, [...taken, ...freshIds(taken, spells)]);
  poolSpells.set(entry, pools);
}

/** Adds the spells of an `InnateSpells` element to those gathered for its entry, each rank and spell once. */
function addInnateSpells({ innateSpells }: Gathered, { entry, spells }: InnateSpellsElement): void {
  const known = innateSpells.get(entry) ?? [];
  innateSpells.set(entry, [...known, ...freshSpells(known, spells)]);
}

/** Adds `spells` to the focus spells of `entry`, each spell once. */
function addFocusSpells({ focusSpells }: Gathered, { entry, spells }: FocusSpellsElement): void {
  const known = focusSpells.get(entry) ?? [];
  focusSpells.set(entry, [...known, ...freshIds(known, spells)]);
}

/** Adds the points of a `FocusPool` element to those gathered for its entry. */
function addFocusPool({ focusPool }: Gathered, { entry, value }: FocusPoolElement): void {
  focusPool.set(entry, (focusPool.get(entry) ?? 0) + value);
}

/** Adds the focus spells and the Focus Points an element gives a focus entry (ADR-0050). */
function gatherFocus(gathered: Gathered, element: RuleElement): void {
  if (element.key === RuleElementKey.FocusSpells) {
    addFocusSpells(gathered, element);
  }

  if (element.key === RuleElementKey.FocusPool) {
    addFocusPool(gathered, element);
  }
}

/** Adds the repertoire spells and counts an element gives an entry (ADR-0062, ADR-0063). */
function gatherRepertoire({ grantedSpells, repertoireCounts, deityRepertoire }: Gathered, element: RuleElement): void {
  if (element.key === RuleElementKey.RepertoireSpells) {
    addGrantedSpells(grantedSpells, element);
  }

  if (element.key === RuleElementKey.RepertoireCount) {
    addRepertoireCount(repertoireCounts, element);
  }

  if (element.key === RuleElementKey.RepertoireDeitySpells) {
    addDeityRepertoire(deityRepertoire, element);
  }
}

/**
 * Adds the spells an element names an entry: its pool spells, deity spells, listed spells, signature spells or focus
 * spells.
 */
export function gatherSpells(gathered: Gathered, element: RuleElement): void {
  if (element.key === RuleElementKey.PoolSpells) {
    addPoolSpells(gathered, element);
  }

  if (element.key === RuleElementKey.DeitySpells) {
    gathered.deitySpells.add(element.entry);
  }

  if (element.key === RuleElementKey.ListSpells) {
    gathered.listSpells.push(element);
  }

  if (element.key === RuleElementKey.SignatureSpells) {
    gathered.signatures.add(element.entry);

    if (element.every === true) {
      gathered.everySignature.add(element.entry);
    }
  }

  gatherFocus(gathered, element);

  if (element.key === RuleElementKey.InnateSpells) {
    addInnateSpells(gathered, element);
  }

  gatherRepertoire(gathered, element);
}

/**
 * The spells the `ListSpells` elements in play add to the list of a prepared or spontaneous entry with `slug` and
 * `tradition`: those naming the entry, and those naming its tradition, each spell once in the order they name them.
 */
export function listedSpells(
  elements: ReadonlyArray<ListSpellsElement>,
  { slug, tradition }: { readonly slug: Slug; readonly tradition: MagicTradition },
): ReadonlyArray<ContentId> {
  const listed: Array<ContentId> = [];

  for (const element of elements) {
    if (element.entry === slug || element.tradition === tradition) {
      listed.push(...freshIds(listed, element.spells));
    }
  }

  return listed;
}
