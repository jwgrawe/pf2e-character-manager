import type { GrantResolution } from '@pioneer/rules/grants';
import type { ContentEntry, ContentRegistry } from '@pioneer/rules/rule-elements';
import { ContentKind } from '@pioneer/rules/sdk';
import type { Activation, ContentId, Frequency } from '@pioneer/rules/sdk';

import { activationMaxima, slotMaxima, useMaxima, wandMaxima } from './counted-resources';
import type { CountedMaxima } from './counted-resources';
import { innateUseMaxima } from './innate-uses';
import type { InventoryItem } from './inventory';
import { itemContent } from './inventory-content';
import { readerOf, runeContent, workingPropertyRunes } from './item-runes';
import { characterSpellcasting } from './spellcasting-build';
import { trackerMaxima } from './trackers';
import type { Tracker } from './trackers';
import type { WandSpell } from './wand-items';

/** Frequencies already read, by registry: a registry's packs never change once loaded. */
const READ = new WeakMap<ContentRegistry, ReadonlyMap<ContentId, Frequency>>();

/** The frequency of the action a feat, class feature or action is, if it has one. */
function frequencyOf(entry: ContentEntry): Frequency | undefined {
  if (entry.kind === ContentKind.Action) {
    return entry.data.frequency;
  }

  if (entry.kind === ContentKind.Feat || entry.kind === ContentKind.ClassFeature) {
    return entry.data.action?.frequency;
  }

  return undefined;
}

/** The frequency of each feat, class feature and action in the registry that has one; read once per registry. */
export function abilityFrequencies(registry: ContentRegistry): ReadonlyMap<ContentId, Frequency> {
  const existing = READ.get(registry);

  if (existing !== undefined) {
    return existing;
  }

  const read = new Map(
    registry.packs
      .flatMap((pack) => pack.otherEntries)
      .flatMap((entry): Array<[ContentId, Frequency]> => {
        const frequency = frequencyOf(entry);

        return frequency === undefined ? [] : [[entry.id, frequency]];
      }),
  );

  READ.set(registry, read);

  return read;
}

/** Activations already read, by registry, for the same reason as `READ`. */
const ACTIVATIONS_READ = new WeakMap<ContentRegistry, ReadonlyMap<ContentId, ReadonlyArray<Activation>>>();

/** The activations with a frequency an item has. */
function activationsOf(entry: ContentEntry): ReadonlyArray<Activation> {
  const physical =
    entry.kind === ContentKind.Armor ||
    entry.kind === ContentKind.Consumable ||
    entry.kind === ContentKind.Equipment ||
    entry.kind === ContentKind.Rune ||
    entry.kind === ContentKind.Shield ||
    entry.kind === ContentKind.Weapon;

  return physical ? (entry.data.activations ?? []) : [];
}

/** The activations with a frequency of each item in the registry that has any; read once per registry. */
export function itemActivations(registry: ContentRegistry): ReadonlyMap<ContentId, ReadonlyArray<Activation>> {
  const existing = ACTIVATIONS_READ.get(registry);

  if (existing !== undefined) {
    return existing;
  }

  const read = new Map(
    registry.packs
      .flatMap((pack) => pack.otherEntries)
      .flatMap((entry): Array<[ContentId, ReadonlyArray<Activation>]> => {
        const activations = activationsOf(entry);

        return activations.length === 0 ? [] : [[entry.id, activations]];
      }),
  );

  ACTIVATIONS_READ.set(registry, read);

  return read;
}

/** The activations with a frequency one inventory line gives: its item's own and those of the property runes working on it. */
export type ActivationsOf = (item: InventoryItem) => ReadonlyArray<Activation>;

/**
 * The activations of an inventory line (`ActivationsOf`) over `registry`: the item's, then those of the etched runes
 * that work on it (a weapon's Gift of Life, armour's Take to the Skies), so a rune's activation is used on its host.
 */
export function itemActivationsOf(registry: ContentRegistry): ActivationsOf {
  const own = itemActivations(registry);
  const entries = itemContent(registry);
  const read = readerOf(runeContent(registry));

  return (item) => [
    ...(own.get(item.item) ?? []),
    ...workingPropertyRunes(item, entries.get(item.item), read).flatMap((rune) => own.get(rune) ?? []),
  ];
}

/** The character's items, the activations with a frequency each of them has, and the wands among them. */
export interface CarriedActivations {
  readonly items: ReadonlyArray<InventoryItem>;
  readonly activations: ActivationsOf;
  readonly wands: ReadonlyMap<ContentId, WandSpell>;
  /** Abilities held without a grant, such as the day's familiar abilities, whose frequencies count too. */
  readonly chosen: ReadonlyArray<ContentId>;
  /** The extra resources the player tracks in play (`trackers.ts`); none when absent. */
  readonly trackers?: ReadonlyArray<Tracker>;
}

/**
 * What the character can spend and how much: a maximum for each rank of each spellcasting entry and pool, and for each
 * feat or action it has with a frequency and each activation with a frequency of its items, each innate spell that
 * isn't a cantrip (once a day) and each extra resource the player tracks, each with the boundary it comes back on.
 */
export function characterCounted(
  resolution: GrantResolution,
  frequencies: ReadonlyMap<ContentId, Frequency>,
  carried: CarriedActivations,
): CountedMaxima {
  const entries = characterSpellcasting(resolution);

  return {
    slots: slotMaxima(entries),
    uses: new Map([
      ...useMaxima([...resolution.items.map(({ entry }) => entry.id), ...carried.chosen], (id) => frequencies.get(id)),
      ...activationMaxima(carried.items, carried.activations),
      ...wandMaxima(carried.items, (id) => carried.wands.get(id)),
      ...innateUseMaxima(entries),
      ...trackerMaxima(carried.trackers ?? []),
    ]),
  };
}
