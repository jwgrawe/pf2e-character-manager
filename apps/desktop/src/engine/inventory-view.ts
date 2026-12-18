/**
 * The sheet's inventory, modes and spells, as plain data: items with how they are carried and invested, Bulk against
 * the character's limits, coins, the toggles (item modes) the character can switch, and the spells it has prepared or
 * innately. Read from the character domain; pure, runs in the engine worker and in tests.
 */
import {
  characterGrants,
  characterInnate,
  characterSpellcasting,
  coinsValue,
  equippedRules,
  INVESTED_MAX,
  investedCount,
  inventoryBulk,
  isContainer,
  isInvestable,
  isWearable,
  itemContent,
  preparedReads,
  preparedSlots,
  purchaseCost,
  spellContent,
} from '@pioneer/character/domain';
import type { CharacterDocument, Inventory, ItemContent, ItemEntry, SlotContent } from '@pioneer/character/domain';
import type { ToggleSlot } from '@pioneer/rules/grants';
import type { ContentRegistry } from '@pioneer/rules/rule-elements';

import { humanise } from './sheet-view';

export interface ItemLineView {
  readonly id: string;
  readonly item: string;
  readonly name: string;
  readonly kind: string;
  readonly level: number;
  readonly quantity: number;
  /** One item's Bulk as printed: `1`, `L`, `—`. */
  readonly bulk: string;
  readonly carry: 'worn' | 'held' | 'stowed' | 'dropped';
  readonly hands?: number;
  readonly invested: boolean;
  /** Whether it works only while invested (the invested trait, or runed armour). */
  readonly investable: boolean;
  /** Whether it is worn (armour, worn items) rather than held. */
  readonly wearable: boolean;
  readonly container?: string;
  /** The line id of the container it is in. */
  readonly containerId?: string;
  /** Whether it holds other items (a backpack, a bag of holding). */
  readonly isContainer: boolean;
  readonly traits: ReadonlyArray<string>;
  readonly homebrew: boolean;
  /** The price of one, in copper (0 when it has none). */
  readonly price: number;
}

export interface ToggleView {
  readonly key: string;
  /** The toggle's label, else the name of the entry that has it. */
  readonly label: string;
  readonly entryName: string;
  /** The content entry that has the toggle (a feat, a stance's action, an item), whose name opens its rules text. */
  readonly entry: string;
  readonly on: boolean;
  readonly suboptions: ReadonlyArray<{ readonly value: string; readonly label: string }>;
  readonly suboption: string | undefined;
  /** Whether an item (as opposed to the build) gives it. */
  readonly fromItem: boolean;
}

export interface CoinsView {
  readonly pp: number;
  readonly gp: number;
  readonly sp: number;
  readonly cp: number;
  /** The whole purse in copper. */
  readonly value: number;
}

export interface InventoryView {
  readonly items: ReadonlyArray<ItemLineView>;
  /** Items an import kept by name (no content matched). */
  readonly customItems: ReadonlyArray<{ readonly id: string; readonly name: string; readonly quantity: number }>;
  readonly coins: CoinsView;
  readonly bulk: { readonly carried: string; readonly encumberedAfter: number; readonly maximum: number; readonly encumbrance: string };
  readonly invested: { readonly count: number; readonly max: number };
  /** What everything carried is worth, coins included, in copper. */
  readonly value: number;
  /** Named places items are kept but not carried (ADR 0013): their items and coins count for no Bulk. */
  readonly locations: ReadonlyArray<StorageLocationView>;
}

export interface StorageLocationView {
  readonly id: string;
  readonly name: string;
  readonly items: ReadonlyArray<ItemLineView>;
  readonly customItems: ReadonlyArray<{ readonly id: string; readonly name: string; readonly quantity: number }>;
  readonly coins: CoinsView;
  /** The Bulk kept there, for information: it is not carried. */
  readonly bulk: string;
  /** What is kept there is worth, coins included, in copper. */
  readonly value: number;
}

export interface SpellListView {
  readonly entry: string;
  readonly tradition: string;
  readonly kind: 'prepared' | 'innate';
  readonly spells: ReadonlyArray<{ readonly slot: string; readonly rank: string; readonly name: string | undefined; readonly castRank?: number }>;
}

/** Light Bulk in tenths, as the sheet prints it: `2`, `2; 3L`, `L`, `—`. */
export function bulkText(light: number): string {
  if (light <= 0) {
    return '—';
  }

  const whole = Math.floor(light / 10);
  const lights = light % 10;

  if (whole === 0) {
    return lights === 1 ? 'L' : `${lights}L`;
  }

  return lights === 0 ? String(whole) : `${whole}; ${lights}L`;
}

function itemBulk(entry: ItemEntry | undefined): string {
  const bulk = (entry?.data as { readonly bulk?: unknown } | undefined)?.bulk;

  if (bulk === 'light') {
    return 'L';
  }

  if (bulk === 'negligible' || bulk === undefined || bulk === 0) {
    return '—';
  }

  return String(bulk);
}

/** Copper as `3 gp 5 sp`. */
export function priceText(copper: number): string {
  if (copper === 0) {
    return '—';
  }

  const parts: Array<string> = [];
  const gp = Math.floor(copper / 100);
  const sp = Math.floor((copper % 100) / 10);
  const cp = copper % 10;

  if (gp > 0) parts.push(`${gp} gp`);
  if (sp > 0) parts.push(`${sp} sp`);
  if (cp > 0) parts.push(`${cp} cp`);

  return parts.join(' ');
}

function coinsView(inventory: Inventory): CoinsView {
  return {
    pp: Number(inventory.coins.pp),
    gp: Number(inventory.coins.gp),
    sp: Number(inventory.coins.sp),
    cp: Number(inventory.coins.cp),
    value: Number(coinsValue(inventory.coins)),
  };
}

/** The lines of one inventory (carried, or a storage location's). */
function lineViews(inventory: Inventory, content: ItemContent, homebrewPacks: ReadonlySet<string>): Array<ItemLineView> {
  const names = new Map(inventory.items.map((line) => [String(line.id), String(line.name ?? content.get(line.item)?.name ?? 'Unknown item')]));

  return inventory.items.map((line): ItemLineView => {
    const entry = content.get(line.item);

    return {
      id: String(line.id),
      item: String(line.item),
      name: names.get(String(line.id)) ?? 'Unknown item',
      kind: entry?.kind ?? 'unknown',
      level: Number(entry?.level ?? 0),
      quantity: Number(line.quantity),
      bulk: itemBulk(entry),
      carry: line.carry.state,
      ...(line.carry.state === 'held' ? { hands: Number(line.carry.hands) } : {}),
      invested: line.invested === true,
      investable: isInvestable(line, entry),
      wearable: entry !== undefined && isWearable(entry),
      ...(line.container === undefined ? {} : { container: names.get(String(line.container)) ?? 'a container', containerId: String(line.container) }),
      isContainer: isContainer(entry),
      traits: (entry?.traits ?? []).map(String),
      homebrew: entry !== undefined && homebrewPacks.has(String(entry.pack)),
      price: entry === undefined ? 0 : Number(purchaseCost((entry.data as unknown as { readonly price?: never }).price, 1 as never)),
    };
  });
}

function worth(lines: ReadonlyArray<ItemLineView>, coins: CoinsView): number {
  return lines.reduce((sum, line) => sum + line.price * line.quantity, coins.value);
}

export function inventoryView(
  document: CharacterDocument,
  registry: ContentRegistry,
  { strength, homebrewPacks }: { readonly strength: number; readonly homebrewPacks: ReadonlySet<string> },
): InventoryView {
  const content = itemContent(registry);
  const { inventory } = document;
  const bulk = inventoryBulk(inventory, content, strength as never);
  const items = lineViews(inventory, content, homebrewPacks);
  const coins = coinsView(inventory);

  return {
    items,
    customItems: inventory.customItems.map((line) => ({ id: String(line.id), name: String(line.name), quantity: Number(line.quantity) })),
    coins,
    bulk: {
      carried: bulkText(Number(bulk.carried)),
      encumberedAfter: Number(bulk.encumberedAfter),
      maximum: Number(bulk.maximum),
      encumbrance: bulk.encumbrance,
    },
    invested: { count: Number(investedCount(inventory.items)), max: Number(INVESTED_MAX) },
    value: worth(items, coins),
    locations: document.storage.map((location): StorageLocationView => {
      const kept = lineViews(location.inventory, content, homebrewPacks);
      const keptCoins = coinsView(location.inventory);

      return {
        id: String(location.id),
        name: String(location.name),
        items: kept,
        customItems: location.inventory.customItems.map((line) => ({ id: String(line.id), name: String(line.name), quantity: Number(line.quantity) })),
        coins: keptCoins,
        bulk: bulkText(Number(inventoryBulk(location.inventory, content, strength as never).carried)),
        value: worth(kept, keptCoins),
      };
    }),
  };
}

function toggleView(toggle: ToggleSlot, slots: SlotContent, fromItem: boolean): ToggleView {
  const entry = slots.lookup.entry(toggle.origin.entry);
  const element = entry?.rules[Number(toggle.rule)] as
    | { readonly display?: { readonly label?: string }; readonly suboptions?: ReadonlyArray<{ readonly value: string; readonly label: string }> }
    | undefined;
  const entryName = String(entry?.name ?? 'Unknown entry');
  const labels = new Map((element?.suboptions ?? []).map((option) => [String(option.value), String(option.label)]));

  return {
    key: String(toggle.key),
    label: element?.display?.label ?? `${entryName}: ${humanise(String(toggle.option).split(':').at(-1) ?? '')}`,
    entryName,
    entry: String(toggle.origin.entry),
    on: toggle.on,
    suboptions: toggle.suboptions.map((value) => ({ value: String(value), label: labels.get(String(value)) ?? humanise(String(value)) })),
    suboption: toggle.suboption === undefined ? undefined : String(toggle.suboption),
    fromItem,
  };
}

/** Every toggle the character can switch: the build's, then its items' (an invested item's daily mode). */
export function toggleViews(document: CharacterDocument, items: ItemContent, slots: SlotContent): Array<ToggleView> {
  const build = characterGrants(document, slots).toggles.map((toggle) => toggleView(toggle, slots, false));
  const equipped = equippedRules(document, items, slots).toggles.map((toggle) => toggleView(toggle, slots, true));
  const seen = new Set<string>();

  return [...build, ...equipped].filter((toggle) => {
    const fresh = !seen.has(toggle.key);
    seen.add(toggle.key);

    return fresh;
  });
}

/** The spells the character has prepared (or in its repertoire) and innately, by entry. */
export function spellListViews(document: CharacterDocument, registry: ContentRegistry, slots: SlotContent): Array<SpellListView> {
  const prepared = preparedSlots(document, preparedReads(document, slots));
  const byEntry = new Map<string, Array<(typeof prepared)[number]>>();

  for (const slot of prepared) {
    const list = byEntry.get(String(slot.entry)) ?? [];
    list.push(slot);
    byEntry.set(String(slot.entry), list);
  }

  const lists: Array<SpellListView> = [...byEntry].map(([entry, entrySlots]) => ({
    entry: humanise(entry),
    tradition: String(entrySlots[0]?.tradition ?? ''),
    kind: 'prepared',
    spells: entrySlots.map((slot) => ({
      slot: String(slot.key),
      rank: String(slot.rank),
      name: slot.pick === undefined ? undefined : String(slot.pick.name),
      castRank: Number(slot.castRank),
    })),
  }));

  const entries = characterSpellcasting(characterGrants(document, slots));
  const innate = characterInnate(entries, spellContent(registry), document.level);

  for (const { entry, spells } of innate) {
    lists.push({
      entry: humanise(String(entry.slug)),
      tradition: String(entry.tradition),
      kind: 'innate',
      spells: spells.map((spell, index) => ({ slot: `${String(entry.slug)}:${index}`, rank: String(spell.rank), name: String(spell.spell.name) })),
    });
  }

  return lists;
}

export interface ShopItemView {
  readonly id: string;
  readonly name: string;
  readonly kind: string;
  readonly level: number;
  readonly rarity: string;
  /** Price of one, in copper, and as printed. */
  readonly price: number;
  readonly priceText: string;
  readonly bulk: string;
  readonly source: string;
  readonly homebrew: boolean;
  readonly traits: ReadonlyArray<string>;
}

/** Items (and kits) the character's content offers, matching `query`, cheapest-level first; at most `limit`. */
function levelOf(entry: object): number {
  return 'level' in entry && typeof entry.level === 'number' ? entry.level : 0;
}

export function shopItems(
  registry: ContentRegistry,
  { query, maxLevel, limit, packs }: { readonly query: string; readonly maxLevel: number | undefined; readonly limit: number; readonly packs: ReadonlyMap<string, { readonly title: string; readonly homebrew: boolean }> },
): { items: Array<ShopItemView>; total: number } {
  const needle = query.trim().toLowerCase();
  const content = itemContent(registry);
  const kits = registry.packs.flatMap((pack) => pack.otherEntries.filter((entry) => entry.kind === 'kit'));
  const candidates = [...content.values(), ...kits].filter(
    (entry) =>
      (needle === '' || String(entry.name).toLowerCase().includes(needle)) &&
      (maxLevel === undefined || levelOf(entry) <= maxLevel),
  );
  const sorted = candidates.toSorted((left, right) => levelOf(left) - levelOf(right) || String(left.name).localeCompare(String(right.name)));

  return {
    total: sorted.length,
    items: sorted.slice(0, limit).map((entry) => {
      const price = Number(purchaseCost((entry.data as unknown as { readonly price?: never }).price, 1 as never));
      const pack = packs.get(String(entry.pack));

      return {
        id: String(entry.id),
        name: String(entry.name),
        kind: entry.kind,
        level: levelOf(entry),
        rarity: String(entry.rarity ?? 'common'),
        price,
        priceText: priceText(price),
        bulk: entry.kind === 'kit' ? '—' : itemBulk(entry as ItemEntry),
        source: pack?.title ?? String(entry.pack),
        homebrew: pack?.homebrew ?? false,
        traits: (entry.traits ?? []).map(String),
      };
    }),
  };
}
