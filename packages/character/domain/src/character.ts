// oxlint-disable max-lines -- the rule elements import from their own library, one line more than the limit left
// oxlint-disable import/max-dependencies -- the rule elements now import from their own library beside the sdk, one more module than before the split
import { ChoiceValue } from '@pioneer/rules/rule-elements';
import { AncestryId, ContentId } from '@pioneer/rules/sdk';
import type { SlotKey } from '@pioneer/rules/sdk';
import { FIRST_VERSION, InstantCodec, Version } from '@pioneer/shared/kernel';
import type { Temporal, UserId } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { CharacterDocumentSchema } from './character-document';
import type { CharacterDocument } from './character-document';
import { CURRENT_SCHEMA_VERSION } from './character-document-upgrades';
import { CHARACTER_LEVEL_MIN, CharacterLevel } from './character-fields';
import type { CharacterId, CharacterName } from './character-fields';
import { CharacterPatchField, isInventoryPatch } from './character-patch';
import type { CharacterPatch, InventoryPatch } from './character-patch';
import { ANCESTRY_SLOT, CLASS_SLOT } from './character-slots';
import { withCoinEdit } from './coin-gifts';
import { LedgerReason } from './coin-ledger';
import { noteFor, reasonFor, withCoinLedger, withCoins, withOpeningEntry } from './coin-ledger-edits';
import { withLoreEdit } from './custom-lore';
import { isDocumentPatch, withDocumentEdit } from './document-edits';
import { withEarnedIncome } from './earn-income';
import { equipmentChange } from './equipment-change';
import { inventoryRefusal } from './inventory';
import type { Inventory, InventoryEdit } from './inventory';
import { lineOf, withAddedItem, withAddedKit, withLineEdit } from './item-purchase';
import type { EditInputs } from './item-purchase';
import { storableLimits } from './rule-limits';
import { withoutPickOverride, withPickOverride } from './pick-overrides';
import type { RuleLimits } from './rule-limits';
import { withoutSelection, withSelection } from './slot-selection';
import type { UnplacedPicks } from './unplaced-picks';

/**
 * JSON shape of a character on the wire: its document at the current schema version, plus the row's version and
 * timestamps. Nothing derived is in it: attribute modifiers are worked out from the boost picks (`attributeModifiers`).
 */
export const CharacterWire = CharacterDocumentSchema.omit({
  schemaVersion: true,
}).extend({
  version: Version,
  createdAt: InstantCodec,
  updatedAt: InstantCodec,
});

interface CharacterProps {
  /** The player's inputs; id, owner, name and level live here and are copied to the row for list queries. */
  readonly document: CharacterDocument;
  readonly version: Version;
  readonly createdAt: Temporal.Instant;
  readonly updatedAt: Temporal.Instant;
}

/** The ancestry picked in the ancestry slot, or `undefined` while the slot is empty. */
function ancestryOf(document: CharacterDocument): AncestryId | undefined {
  const picked = AncestryId.safeParse(document.build.choices[ANCESTRY_SLOT]);

  return picked.success ? picked.data : undefined;
}

/** The class picked in the class slot, or `undefined` while the slot is empty. */
function classOf(document: CharacterDocument): ContentId | undefined {
  const picked = ContentId.safeParse(document.build.choices[CLASS_SLOT]);

  return picked.success ? picked.data : undefined;
}

/**
 * Character aggregate root, stored as its `CharacterDocument`. Immutable: every change returns a new instance,
 * which is what Angular signals want and what keeps server-side invariants in one place.
 *
 * Serialization: `Character.codec` decodes wire JSON into a `Character` and encodes it back. Use
 * `Character.codec.parse(unknown)` at trust boundaries.
 */
export class Character {
  public static readonly codec = z.codec(CharacterWire, z.instanceof(Character), {
    decode: ({ version, createdAt, updatedAt, ...document }) =>
      new Character({
        document: { ...document, schemaVersion: CURRENT_SCHEMA_VERSION },
        version,
        createdAt,
        updatedAt,
      }),
    encode: (character) => {
      const { schemaVersion: _current, ...document } = character.document;

      return {
        ...document,
        version: character.version,
        createdAt: character.createdAt,
        updatedAt: character.updatedAt,
      };
    },
  });

  public readonly document: CharacterDocument;
  public readonly version: Version;
  public readonly id: CharacterId;
  /** The user who created it; only they may see or change it. */
  public readonly ownerId: UserId;
  public readonly name: CharacterName;
  public readonly ancestry: AncestryId | undefined;
  /** The class picked in the class slot; copied to the row, as the ancestry is, so the list can filter by it. */
  public readonly classId: ContentId | undefined;
  public readonly level: CharacterLevel;
  public readonly createdAt: Temporal.Instant;
  public readonly updatedAt: Temporal.Instant;

  public constructor(props: CharacterProps) {
    this.document = props.document;
    this.version = props.version;
    this.id = props.document.id;
    this.ownerId = props.document.ownerId;
    this.name = props.document.name;
    this.ancestry = ancestryOf(props.document);
    this.classId = classOf(props.document);
    this.level = props.document.level;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  public static create(input: {
    readonly id: CharacterId;
    readonly ownerId: UserId;
    readonly name: CharacterName;
    readonly ancestry: AncestryId;
    readonly level?: CharacterLevel;
    readonly choices?: Readonly<Record<SlotKey, ChoiceValue>>;
    readonly inventory?: Inventory;
    readonly unplaced?: UnplacedPicks | undefined;
    readonly boons?: ReadonlyArray<ContentId> | undefined;
    readonly customEffects?: CharacterDocument['customEffects'] | undefined;
    readonly now: Temporal.Instant;
  }): Character {
    return new Character({
      document: CharacterDocumentSchema.parse({
        schemaVersion: CURRENT_SCHEMA_VERSION,
        id: input.id,
        ownerId: input.ownerId,
        name: input.name,
        level: input.level ?? CharacterLevel.parse(CHARACTER_LEVEL_MIN),
        build: {
          choices: { ...input.choices, [ANCESTRY_SLOT]: ChoiceValue.parse(input.ancestry) },
          boons: input.boons,
          ...input.unplaced,
        },
        inventory: input.inventory === undefined ? undefined : withOpeningEntry(input.inventory),
        customEffects: input.customEffects,
      }),
      version: FIRST_VERSION,
      createdAt: input.now,
      updatedAt: input.now,
    });
  }

  /**
   * Apply one edit. Version bump is the repository's job. An added item takes `inputs.newItemId`, an added kit adds
   * `inputs.kitItems` and a bought one costs `inputs.cost`, which the caller works out, as it gives `now`. An edit that
   * leaves the document invalid (an inventory edit `inventoryRefusal` refuses, an add with no id or lines, a purchase
   * with no cost or one the coins don't cover) is a caller's bug and throws; the service checks edits first.
   */
  public apply(patch: CharacterPatch, now: Temporal.Instant, inputs: EditInputs = {}): Character {
    const { document } = { ...this.toProps(), ...this.#changes(patch, inputs, now) };
    const checked = CharacterDocumentSchema.safeParse(document);

    if (!checked.success) {
      throw new TypeError(`Edit ${patch.field} leaves the document invalid: ${z.prettifyError(checked.error)}`);
    }

    return new Character({
      ...this.toProps(),
      document: withCoinLedger({
        before: this.document,
        after: document,
        reason: reasonFor(patch),
        note: noteFor(patch),
        now,
      }),
      updatedAt: now,
    });
  }

  #changes(patch: CharacterPatch, inputs: EditInputs, now: Temporal.Instant): Partial<CharacterProps> {
    if (isInventoryPatch(patch)) {
      return this.#stockChanges(patch, inputs);
    }

    if (isDocumentPatch(patch)) {
      return { document: withDocumentEdit(this.document, patch, { inputs, now }) };
    }

    switch (patch.field) {
      case CharacterPatchField.Name: {
        return { document: { ...this.document, name: patch.value } };
      }

      case CharacterPatchField.Level: {
        return { document: { ...this.document, level: patch.value } };
      }

      case CharacterPatchField.SelectSlot: {
        return {
          document: withLoreEdit(
            withSelection(withoutPickOverride(this.document, patch.slot), {
              slot: patch.slot,
              value: patch.selection,
              countsAsSwap: inputs.countsAsSwap === true,
            }),
            patch,
          ),
        };
      }

      case CharacterPatchField.ClearSlot: {
        return {
          document: withLoreEdit(
            withoutSelection(withoutPickOverride(this.document, patch.slot), {
              slot: patch.slot,
              countsAsSwap: inputs.countsAsSwap === true,
            }),
          ),
        };
      }

      case CharacterPatchField.OverrideSlot: {
        return { document: withPickOverride(this.document, patch) };
      }

      case CharacterPatchField.CarryItem:
      case CharacterPatchField.InvestItem:
      case CharacterPatchField.SetItemBroken:
      case CharacterPatchField.SetItemState:
      case CharacterPatchField.SetItemCompanion:
      case CharacterPatchField.EtchRune:
      case CharacterPatchField.EraseRune:
      case CharacterPatchField.TransferRune: {
        return this.#stock(patch, (inventory) => equipmentChange(inventory, patch), inputs.limits);
      }

      default: {
        const unreachable: never = patch;
        throw new TypeError(`Unhandled character patch: ${JSON.stringify(unreachable)}`);
      }
    }
  }

  /** The inventory edits, each checked by `#stock`. */
  #stockChanges(patch: InventoryPatch, inputs: EditInputs): Partial<CharacterProps> {
    switch (patch.field) {
      case CharacterPatchField.GiftItem:
      case CharacterPatchField.BuyItem: {
        return this.#stock(patch, (inventory) => withAddedItem(inventory, patch, inputs), inputs.limits);
      }

      case CharacterPatchField.GiftKit:
      case CharacterPatchField.BuyKit: {
        return this.#stock(patch, (inventory) => withAddedKit(inventory, patch, inputs), inputs.limits);
      }

      case CharacterPatchField.RemoveItem:
      case CharacterPatchField.SetItemQuantity:
      case CharacterPatchField.MoveItem:
      case CharacterPatchField.RenameItem:
      case CharacterPatchField.SetCustomItemBulk: {
        return this.#stock(
          { ...patch, line: lineOf(patch) },
          (inventory) => withLineEdit(inventory, patch),
          inputs.limits,
        );
      }

      case CharacterPatchField.SetCoins: {
        return { document: withCoins(this.document, patch.coins) };
      }

      case CharacterPatchField.EarnIncome: {
        return { document: withEarnedIncome(this.document, patch) };
      }

      case CharacterPatchField.GiftCoins:
      case CharacterPatchField.TakeCoins:
      case CharacterPatchField.SimplifyCoins: {
        return { document: withCoinEdit(this.document, patch) };
      }

      default: {
        const unreachable: never = patch;
        throw new TypeError(`Unhandled character patch: ${JSON.stringify(unreachable)}`);
      }
    }
  }

  /** The document with its inventory changed by `change`, once the inventory allows `edit` within the table's `limits`. */
  #stock(
    edit: InventoryEdit,
    change: (inventory: Inventory) => Inventory,
    limits: RuleLimits | undefined,
  ): Partial<CharacterProps> {
    const refusal = inventoryRefusal(this.document.inventory, edit, storableLimits(limits));

    if (refusal !== undefined) {
      throw new TypeError(`Refused inventory edit: ${refusal.message.key}`);
    }

    return {
      document: {
        ...this.document,
        inventory: change(this.document.inventory),
      },
    };
  }

  public withVersion(version: Version): Character {
    return new Character({ ...this.toProps(), version });
  }

  /**
   * This character with `inventory` in place of its own, as a play edit that breaks or destroys an item leaves it. Any
   * coins it moves are entered as a transfer between purses unless `reason` says otherwise.
   */
  public withInventory(
    inventory: Inventory,
    now: Temporal.Instant,
    reason: LedgerReason = LedgerReason.Transfer,
  ): Character {
    return new Character({
      ...this.toProps(),
      document: withCoinLedger({
        before: this.document,
        after: { ...this.document, inventory },
        reason,
        now,
      }),
      updatedAt: now,
    });
  }

  private toProps(): CharacterProps {
    return {
      document: this.document,
      version: this.version,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }
}
