import { ChoiceValue } from '@pioneer/rules/rule-elements';
import { Bulk, ContentId, DegreeOfSuccessSchema, RichText, SlotKey } from '@pioneer/rules/sdk';
import { Version } from '@pioneer/shared/kernel';
import type { ValueOf } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { CharacterLevel, CharacterName } from './character-fields';
import { PortraitStamp } from './character-portrait-image';
import { CoinGrantFields } from './coin-grant';
import { CompanionId } from './companion';
import { CustomEffectId, CustomEffectInput } from './custom-effect-schema';
import { LanguageName } from './custom-language';
import { LoreName } from './custom-lore';
import { DowntimePatchField, DowntimePatchSchemas } from './downtime-patch';
import { EarnDays, EarnRank, TaskLevel } from './earn-income-fields';
import { CoinsSchema, InventoryItemId, InventoryItemName, ItemQuantity } from './inventory';
import { CarrySchema } from './item-carry';
import { ItemStateSchema } from './item-state';
import { OverrideId, OverrideInput, OverrideReason } from './override-schema';
import { PICK_OVERRIDE_NOTE_MAX } from './pick-overrides';
import type { UntargetedPatch } from './patch-kinds';
import { RuneEtchingSchema, RuneRefSchema } from './rune-etching';
import { SpellbookPatchField, SpellbookPatchSchemas } from './spellbooks';
import { StoragePatchField, StoragePatchSchemas } from './storage-patch';

/** Every edit the sheet makes: a field, a choice slot or the inventory. One PATCH per edit. */
export const CharacterPatchField = {
  Name: 'name',
  Level: 'level',
  /** Pick an option in any slot the engine offers. */
  SelectSlot: 'selectSlot',
  ClearSlot: 'clearSlot',
  /**
   * Pick an option anyway, past what the rules allow (ADR 0018): stored like any pick and recorded as an override with
   * the player's note. Sent again for the same pick, it changes the note.
   */
  OverrideSlot: 'overrideSlot',
  /**
   * An item from content joins the inventory without paying (loot, a GM's reward, starting gear), loose or in a
   * container; the server gives it its id. Its audit rows name `giftItem`, apart from a purchase.
   */
  GiftItem: 'giftItem',
  /**
   * An item from content bought at its price times the quantity, paid from the coins with change made; refused when
   * the coins are worth less. Its audit rows name `buyItem`.
   */
  BuyItem: 'buyItem',
  /**
   * Every item in a kit joins the inventory without paying, loose or in a container, with what a container in the kit
   * holds inside it; the server gives each its id. Its audit rows name `giftKit`.
   */
  GiftKit: 'giftKit',
  /** A kit's items, as `giftKit` adds them, bought at the kit's price with change made. Its audit rows name `buyKit`. */
  BuyKit: 'buyKit',
  /** An item leaves the inventory; what it held moves out to where it was. */
  RemoveItem: 'removeItem',
  SetItemQuantity: 'setItemQuantity',
  /** An item goes into a container, or out of one when `container` is absent. */
  MoveItem: 'moveItem',
  /** The player's name for an item, or the content's again when `name` is absent. */
  RenameItem: 'renameItem',
  /** What one of a custom item (an import's item no content matched) weighs: negligible, light or whole Bulk. */
  SetCustomItemBulk: 'setCustomItemBulk',
  /** How an item is carried: worn, held in one or two hands, stowed or dropped. */
  CarryItem: 'carryItem',
  /** An item is invested, or no longer is. */
  InvestItem: 'investItem',
  /** An item is marked broken, or repaired (a broken wand can't be cast); or its state is set (empty clears it). */
  SetItemBroken: 'setItemBroken',
  SetItemState: 'setItemState',
  /** An item is given to a companion, or taken back (no companion): a familiar's gear, its tattoo, a morsel it holds. */
  SetItemCompanion: 'setItemCompanion',
  /** A rune etched onto a weapon, armour or a shield: a fundamental one at a grade, or a property one. */
  EtchRune: 'etchRune',
  /** An etched rune erased from an item. */
  EraseRune: 'eraseRune',
  /** An etched rune moved from one item onto another. */
  TransferRune: 'transferRune',
  SetCoins: 'setCoins',
  /** Days of a task worked for pay (Earn Income): the rolled degree and the rank pay the day's coins into the purse. */
  EarnIncome: 'earnIncome',
  /** Coins added without paying (loot, a GM's reward, a gift), in any mix of denominations, with a note. */
  GiftCoins: 'giftCoins',
  /** Coins taken from the purse, refused when it is worth less; with a note. */
  TakeCoins: 'takeCoins',
  /** Small coins traded up for larger ones (10 cp to 1 sp, 10 sp to 1 gp, 10 gp to 1 pp): the value never changes. */
  SimplifyCoins: 'simplifyCoins',
  /** An uncommon or rare spell the character may prepare from now on. */
  GrantSpellAccess: 'grantSpellAccess',
  /** A spell the character no longer has access to; picks of it stay, invalid. */
  RevokeSpellAccess: 'revokeSpellAccess',
  /** An imported feat no slot took, taken off the list so it stops being flagged. */
  DismissUnplacedFeat: 'dismissUnplacedFeat',
  /** An imported heritage the ancestry does not offer, taken off the build so it stops being flagged. */
  DismissUnplacedHeritage: 'dismissUnplacedHeritage',
  /** An imported language no slot held, taken off the list so it stops being flagged. */
  DismissUnplacedLanguage: 'dismissUnplacedLanguage',
  /** An imported spell no slot took, taken off the list so it stops being flagged. */
  DismissUnplacedSpell: 'dismissUnplacedSpell',
  /** A custom language an import kept by name, taken off the build. */
  RemoveCustomLanguage: 'removeCustomLanguage',
  /** A permanent boon (an effect) put on the build, its rules in play for good (#511). */
  /** A ritual the character learned, put on the build's known rituals (#516). */
  AddRitual: 'addRitual',
  /** A ritual taken off the build's known rituals. */
  RemoveRitual: 'removeRitual',
  AddBoon: 'addBoon',
  /** A permanent boon taken off the build. */
  RemoveBoon: 'removeBoon',
  ...DowntimePatchField,
  /** Storage locations, and moving items and coins between them and the character (`storage-patch.ts`). */
  ...StoragePatchField,
  /** The spellbooks the player keeps (`spellbooks.ts`). */
  ...SpellbookPatchField,
  /** A modifier or pinned value put on a statistic by hand, with the reason for it (#1127). */
  AddOverride: 'addOverride',
  /** An override changed; the state it replaces is kept. */
  EditOverride: 'editOverride',
  /** An override taken off, with the reason; it stays on record, no longer in force. */
  RemoveOverride: 'removeOverride',
  /** A named bundle of adjust lines with one reason, switched on from the start. */
  AddCustomEffect: 'addCustomEffect',
  /** A custom effect switched on or off; every line goes or comes back together. */
  ToggleCustomEffect: 'toggleCustomEffect',
  /** A custom effect taken off, with the reason; it stays on record, no longer in force. */
  RemoveCustomEffect: 'removeCustomEffect',
  /** What the character looks like; empty rich text clears it. */
  SetAppearance: 'setAppearance',
  /** How the character acts and what they care about; empty rich text clears it. */
  SetPersonality: 'setPersonality',
  SetPortrait: 'setPortrait',
} as const;

export type CharacterPatchField = ValueOf<typeof CharacterPatchField>;

export const CharacterPatchSchema = z.discriminatedUnion('field', [
  z.object({ field: z.literal(CharacterPatchField.Name), value: CharacterName }),
  z.object({ field: z.literal(CharacterPatchField.Level), value: CharacterLevel }),
  z.object({
    field: z.literal(CharacterPatchField.SelectSlot),
    slot: SlotKey,
    selection: ChoiceValue,
    /** The player's name for the custom Lore a `lore:<topic>` selection picks (#572). */
    loreName: LoreName.optional(),
  }),
  z.object({ field: z.literal(CharacterPatchField.ClearSlot), slot: SlotKey }),
  z.object({
    field: z.literal(CharacterPatchField.OverrideSlot),
    slot: SlotKey,
    selection: ChoiceValue,
    note: z.string().max(PICK_OVERRIDE_NOTE_MAX).optional(),
  }),
  z.object({
    field: z.literal(CharacterPatchField.GiftItem),
    item: ContentId,
    quantity: ItemQuantity,
    container: InventoryItemId.optional(),
  }),
  z.object({
    field: z.literal(CharacterPatchField.BuyItem),
    item: ContentId,
    quantity: ItemQuantity,
    container: InventoryItemId.optional(),
  }),
  z.object({ field: z.literal(CharacterPatchField.GiftKit), kit: ContentId, container: InventoryItemId.optional() }),
  z.object({ field: z.literal(CharacterPatchField.BuyKit), kit: ContentId, container: InventoryItemId.optional() }),
  z.object({ field: z.literal(CharacterPatchField.RemoveItem), id: InventoryItemId }),
  z.object({ field: z.literal(CharacterPatchField.SetItemQuantity), id: InventoryItemId, quantity: ItemQuantity }),
  z.object({
    field: z.literal(CharacterPatchField.MoveItem),
    id: InventoryItemId,
    container: InventoryItemId.optional(),
  }),
  z.object({
    field: z.literal(CharacterPatchField.RenameItem),
    id: InventoryItemId,
    name: InventoryItemName.optional(),
  }),
  z.object({ field: z.literal(CharacterPatchField.SetCustomItemBulk), id: InventoryItemId, bulk: Bulk }),
  z.object({ field: z.literal(CharacterPatchField.CarryItem), id: InventoryItemId, carry: CarrySchema }),
  z.object({ field: z.literal(CharacterPatchField.InvestItem), id: InventoryItemId, invested: z.boolean() }),
  z.object({ field: z.literal(CharacterPatchField.SetItemBroken), id: InventoryItemId, broken: z.boolean() }),
  z.object({ field: z.literal(CharacterPatchField.SetItemState), id: InventoryItemId, state: ItemStateSchema }),
  z.object({
    field: z.literal(CharacterPatchField.SetItemCompanion),
    id: InventoryItemId,
    companion: CompanionId.optional(),
  }),
  z.object({ field: z.literal(CharacterPatchField.EtchRune), id: InventoryItemId, rune: RuneEtchingSchema }),
  z.object({ field: z.literal(CharacterPatchField.EraseRune), id: InventoryItemId, rune: RuneRefSchema }),
  z.object({
    field: z.literal(CharacterPatchField.TransferRune),
    id: InventoryItemId,
    to: InventoryItemId,
    rune: RuneRefSchema,
  }),
  z.object({ field: z.literal(CharacterPatchField.SetCoins), coins: CoinsSchema }),
  z.object({
    field: z.literal(CharacterPatchField.EarnIncome),
    level: TaskLevel,
    rank: EarnRank,
    degree: DegreeOfSuccessSchema,
    days: EarnDays,
  }),
  z.object({ field: z.literal(CharacterPatchField.GiftCoins), ...CoinGrantFields }),
  z.object({ field: z.literal(CharacterPatchField.TakeCoins), ...CoinGrantFields }),
  z.object({ field: z.literal(CharacterPatchField.SimplifyCoins) }),
  z.object({ field: z.literal(CharacterPatchField.GrantSpellAccess), spell: ContentId }),
  z.object({ field: z.literal(CharacterPatchField.RevokeSpellAccess), spell: ContentId }),
  z.object({ field: z.literal(CharacterPatchField.DismissUnplacedFeat), feat: ContentId }),
  z.object({ field: z.literal(CharacterPatchField.DismissUnplacedHeritage), heritage: ContentId }),
  z.object({ field: z.literal(CharacterPatchField.DismissUnplacedLanguage), language: ContentId }),
  z.object({ field: z.literal(CharacterPatchField.DismissUnplacedSpell), spell: ContentId }),
  z.object({ field: z.literal(CharacterPatchField.RemoveCustomLanguage), language: LanguageName }),
  z.object({ field: z.literal(CharacterPatchField.AddRitual), ritual: ContentId }),
  z.object({ field: z.literal(CharacterPatchField.RemoveRitual), ritual: ContentId }),
  z.object({ field: z.literal(CharacterPatchField.AddBoon), boon: ContentId }),
  z.object({ field: z.literal(CharacterPatchField.RemoveBoon), boon: ContentId }),
  z.object({ field: z.literal(CharacterPatchField.AddOverride), override: OverrideInput }),
  z.object({ field: z.literal(CharacterPatchField.EditOverride), id: OverrideId, override: OverrideInput }),
  z.object({ field: z.literal(CharacterPatchField.RemoveOverride), id: OverrideId, reason: OverrideReason }),
  z.object({ field: z.literal(CharacterPatchField.AddCustomEffect), effect: CustomEffectInput }),
  z.object({ field: z.literal(CharacterPatchField.ToggleCustomEffect), id: CustomEffectId, enabled: z.boolean() }),
  z.object({ field: z.literal(CharacterPatchField.RemoveCustomEffect), id: CustomEffectId, reason: OverrideReason }),
  ...DowntimePatchSchemas,
  ...StoragePatchSchemas,
  ...SpellbookPatchSchemas,
  z.object({ field: z.literal(CharacterPatchField.SetAppearance), value: RichText }),
  z.object({ field: z.literal(CharacterPatchField.SetPersonality), value: RichText }),
  z.object({ field: z.literal(CharacterPatchField.SetPortrait), value: PortraitStamp.optional() }),
]);

export type CharacterPatch = z.infer<typeof CharacterPatchSchema>;

/** PATCH body: the edit plus the version the client last saw. */
export const PatchCharacterBody = z.object({
  expectedVersion: Version,
  patch: CharacterPatchSchema,
});

export type PatchCharacterBody = z.infer<typeof PatchCharacterBody>;

/** The edits that change what the inventory holds, apart from how items are carried. */
export type InventoryPatch = Exclude<
  CharacterPatch,
  | UntargetedPatch
  | {
      readonly field:
        | typeof CharacterPatchField.CarryItem
        | typeof CharacterPatchField.InvestItem
        | typeof CharacterPatchField.SetItemBroken
        | typeof CharacterPatchField.SetItemState
        | typeof CharacterPatchField.SetItemCompanion
        | typeof CharacterPatchField.EtchRune
        | typeof CharacterPatchField.EraseRune
        | typeof CharacterPatchField.TransferRune;
    }
>;

/** The edits that add a kit's items: a gift, or a purchase. */
export type KitPatch = Extract<
  CharacterPatch,
  { readonly field: typeof CharacterPatchField.GiftKit | typeof CharacterPatchField.BuyKit }
>;

/** Whether `patch` adds a kit's items (`KitPatch`). */
export function isKitPatch(patch: CharacterPatch): patch is KitPatch {
  return patch.field === CharacterPatchField.GiftKit || patch.field === CharacterPatchField.BuyKit;
}

const INVENTORY_FIELDS: ReadonlySet<CharacterPatchField> = new Set<InventoryPatch['field']>([
  CharacterPatchField.GiftItem,
  CharacterPatchField.BuyItem,
  CharacterPatchField.GiftKit,
  CharacterPatchField.BuyKit,
  CharacterPatchField.RemoveItem,
  CharacterPatchField.SetItemQuantity,
  CharacterPatchField.MoveItem,
  CharacterPatchField.RenameItem,
  CharacterPatchField.SetCustomItemBulk,
  CharacterPatchField.SetCoins,
  CharacterPatchField.EarnIncome,
  CharacterPatchField.GiftCoins,
  CharacterPatchField.TakeCoins,
  CharacterPatchField.SimplifyCoins,
]);

/** Whether `patch` changes what the inventory holds (`InventoryPatch`). */
export function isInventoryPatch(patch: CharacterPatch): patch is InventoryPatch {
  return INVENTORY_FIELDS.has(patch.field);
}
