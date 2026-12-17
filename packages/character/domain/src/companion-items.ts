import { SlotKey, slugName } from '@pioneer/rules/sdk';
import type { ValueOf } from '@pioneer/shared/kernel';

import type { CompanionId } from './companion';
import { CompanionStatus, companionStatus } from './companion-status';
import type { CompanionsPlay } from './companion-status';
import type { Inventory, InventoryItem, InventoryItemId } from './inventory';
import type { ItemContent, ItemEntry } from './inventory-content';

/** The items that exist for a familiar (familiar-catalogue.md). Each is recognised by its content slug. */
const CompanionItemKind = {
  /** A tattoo the familiar melds into. Its magic ends when the familiar dies. */
  Tattoo: 'tattoo',
  /** A treat keyed to one familiar ability, which the familiar gains when fed. */
  Morsel: 'morsel',
  /** A collar whose invested wearer has a silvanshee pet: a familiar granted by an item, not a slot. */
  Collar: 'collar',
} as const;

type CompanionItemKind = ValueOf<typeof CompanionItemKind>;

const KINDS: ReadonlyMap<string, CompanionItemKind> = new Map([
  ['familiar-tattoo', CompanionItemKind.Tattoo],
  ['familiar-morsel', CompanionItemKind.Morsel],
  ['silvanshee-collar', CompanionItemKind.Collar],
]);

/** Which companion item `entry` is, if any. */
function companionItemKind(entry: ItemEntry | undefined): CompanionItemKind | undefined {
  return entry === undefined ? undefined : KINDS.get(slugName(entry.slug));
}

/** `inventory` with the line `id` given to `companion`, or taken back when there is none; another line is no change. */
export function setItemCompanion(
  inventory: Inventory,
  id: InventoryItemId,
  companion: CompanionId | undefined,
): Inventory {
  return {
    ...inventory,
    items: inventory.items.map((line) => {
      if (line.id !== id) {
        return line;
      }

      const { companion: _taken, ...rest } = line;

      return companion === undefined ? rest : { ...rest, companion };
    }),
  };
}

/**
 * Whether an active item still works on the master, given its companions' play state. A line with no companion always
 * does. A familiar tattoo works while its familiar lives: a dead familiar's tattoo is mundane (Impossible Magic pg. 242),
 * derived rather than written, so a familiar brought back restores it. A silvanshee collar is the master's. Any other
 * item a companion carries works on that companion, not on the master.
 */
export function worksOnMaster(item: InventoryItem, entry: ItemEntry, companions: CompanionsPlay): boolean {
  const { companion } = item;

  if (companion === undefined) {
    return true;
  }

  const kind = companionItemKind(entry);

  return kind === CompanionItemKind.Tattoo
    ? companionStatus(companions, companion) !== CompanionStatus.Dead
    : kind === CompanionItemKind.Collar;
}

/** The slot key a collar's pet is granted under: the inventory line, so the pet follows that one collar. */
export function collarSlot(line: InventoryItemId): SlotKey {
  return SlotKey.parse(`item:${line}`);
}

/** Which collar lines an edit starts or stops wearing, and so which pets it grants or lets go. */
export interface CollarChange {
  /** The collar lines invested after the edit and not before. */
  readonly grant: ReadonlyArray<InventoryItemId>;
  /** The collar lines invested before the edit and not after (uninvested, or gone). */
  readonly release: ReadonlyArray<InventoryItemId>;
}

function wornCollars(inventory: Inventory, content: ItemContent): ReadonlySet<InventoryItemId> {
  return new Set(
    inventory.items
      .filter(
        (line) => line.invested === true && companionItemKind(content.get(line.item)) === CompanionItemKind.Collar,
      )
      .map((line) => line.id),
  );
}

/** The collars `after` wears that `before` did not, and the ones it no longer does. */
export function collarChange(before: Inventory, after: Inventory, content: ItemContent): CollarChange {
  const was = wornCollars(before, content);
  const is = wornCollars(after, content);

  return { grant: [...is].filter((id) => !was.has(id)), release: [...was].filter((id) => !is.has(id)) };
}
