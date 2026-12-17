import { CopperValue, DegreeOfSuccess } from '@pioneer/rules/sdk';
import type { ValueOf } from '@pioneer/shared/kernel';

import type { CharacterDocument } from './character-document';
import { CharacterPatchField } from './character-patch';
import { withCoins } from './coin-ledger-edits';
import { CRAFT_DAYS_MAX, CRAFTING_SETUP_DAYS, CraftProgress } from './crafting-fields';
import type { CraftDays, CraftingProject } from './crafting-fields';
import type { CraftingPatch } from './crafting-patch';
import { addCopper, CORE_EARN_INCOME, incomeForDays } from './earn-income';
import { EarnDays } from './earn-income-fields';
import type { EarnRank } from './earn-income-fields';
import { formulaFor } from './formula-book';
import { addItem, ItemQuantity } from './inventory';
import type { EditInputs } from './item-purchase';
import { payCost } from './purse';

const NO_COPPER = CopperValue.parse(0);
const NO_DAYS = 0;
const ONE_ITEM = ItemQuantity.parse(1);

/** Raw materials are half the price; a critical failure spoils a tenth of them. */
const HALF = 2;
const SPOILED_TENTH = 10;

/** What a project's check came to: the rank in Crafting and the degree of success it reached. */
export interface CraftingCheck {
  readonly rank: EarnRank;
  readonly degree: DegreeOfSuccess;
}

/** Why a quantity can't be made of an item: it is not sold in batches, or is not a whole number of them. */
export const BatchRefusal = {
  /** The item is sold singly, and only one is made at a time. */
  NotBatch: 'notBatch',
  /** The item is sold in batches, and the quantity is not a whole number of them. */
  Size: 'size',
} as const;

export type BatchRefusal = ValueOf<typeof BatchRefusal>;

/** Why `quantity` can't be crafted of an item sold `batch` to a price, or undefined when it can. */
export function batchRefusal(batch: ItemQuantity, quantity: ItemQuantity): BatchRefusal | undefined {
  if (batch === ONE_ITEM) {
    return quantity === ONE_ITEM ? undefined : BatchRefusal.NotBatch;
  }

  return quantity % batch === 0 ? undefined : BatchRefusal.Size;
}

/** The raw materials a project of an item of `price` starts with: half the price. */
export function craftingMaterials(price: CopperValue): CopperValue {
  return CopperValue.parse(Math.floor(price / HALF));
}

/** How a finished project ended. */
export const CraftingResult = {
  /** The item is made: it joins the inventory and `pay` completes its price. */
  Made: 'made',
  /** The item is not made: `refund` of the raw materials come back. */
  Lost: 'lost',
} as const;

export type CraftingResult = ValueOf<typeof CraftingResult>;

/** What the check does to the project: the item or not, the coins still to pay and the coins that come back. */
export interface CraftingOutcome {
  readonly result: CraftingResult;
  readonly pay: CopperValue;
  readonly refund: CopperValue;
}

/** The days past the setup, which the rules let reduce the remaining cost like days of Earn Income. */
function extraDays(project: CraftingProject): EarnDays | undefined {
  const extra = project.daysDone - CRAFTING_SETUP_DAYS;

  return extra > NO_DAYS ? EarnDays.parse(extra) : undefined;
}

/** What the extra days take off the remaining price: a day's income for the item's level at the check's degree. */
function reduction(project: CraftingProject, { rank, degree }: CraftingCheck): CopperValue {
  const extra = extraDays(project);

  return extra === undefined
    ? NO_COPPER
    : incomeForDays(CORE_EARN_INCOME, { level: project.level, rank, degree }, extra);
}

/** The coins still owed for a made item: the half of the price not paid, less what the extra days take off. */
function remaining(project: CraftingProject, check: CraftingCheck): CopperValue {
  const unpaid = project.price - project.materials;

  return CopperValue.parse(Math.max(NO_DAYS, unpaid - reduction(project, check)));
}

/**
 * How `project` ends on `check`. A success or critical success makes the item for the rest of its price, the extra
 * days reducing it; a failure makes nothing and returns all the materials, and a critical failure spoils a tenth of them.
 */
export function craftingOutcome(project: CraftingProject, check: CraftingCheck): CraftingOutcome {
  switch (check.degree) {
    case DegreeOfSuccess.CriticalFailure: {
      const spoiled = Math.ceil(project.materials / SPOILED_TENTH);

      return { result: CraftingResult.Lost, pay: NO_COPPER, refund: CopperValue.parse(project.materials - spoiled) };
    }

    case DegreeOfSuccess.Failure: {
      return { result: CraftingResult.Lost, pay: NO_COPPER, refund: project.materials };
    }

    case DegreeOfSuccess.Success:
    case DegreeOfSuccess.CriticalSuccess: {
      return { result: CraftingResult.Made, pay: remaining(project, check), refund: NO_COPPER };
    }

    default: {
      return check.degree satisfies never;
    }
  }
}

/** Why a crafting edit can't be made on the build as it stands. */
export const CraftingRefusal = {
  /** A project is under way already. */
  Busy: 'busy',
  /** The book has no formula for the item, or it is archived. */
  NoFormula: 'noFormula',
  /** The character is crafting nothing. */
  None: 'none',
  /** The four setup days are not worked yet. */
  NotSetUp: 'notSetUp',
} as const;

export type CraftingRefusal = ValueOf<typeof CraftingRefusal>;

/** Why `patch` can't be made on `document`, or undefined when it can. The item, the level and the coins are the service's to check. */
export function craftingRefusal(document: CharacterDocument, patch: CraftingPatch): CraftingRefusal | undefined {
  const { crafting } = document.build;

  switch (patch.field) {
    case CharacterPatchField.StartCrafting: {
      if (crafting !== undefined) {
        return CraftingRefusal.Busy;
      }

      return formulaFor(document, patch.item)?.archived === false ? undefined : CraftingRefusal.NoFormula;
    }

    case CharacterPatchField.WorkCrafting:
    case CharacterPatchField.CancelCrafting: {
      return crafting === undefined ? CraftingRefusal.None : undefined;
    }

    case CharacterPatchField.FinishCrafting: {
      if (crafting === undefined) {
        return CraftingRefusal.None;
      }

      return crafting.daysDone < CRAFTING_SETUP_DAYS ? CraftingRefusal.NotSetUp : undefined;
    }

    default: {
      return patch satisfies never;
    }
  }
}

/** The project in `document`; asking for one it has not got is a caller's bug. */
function projectOf(document: CharacterDocument): CraftingProject {
  const { crafting } = document.build;

  if (crafting === undefined) {
    throw new TypeError('The character is not crafting anything');
  }

  return crafting;
}

/** `document` without its crafting project. */
function withoutProject(document: CharacterDocument): CharacterDocument {
  const { crafting: _project, ...build } = document.build;

  return { ...document, build };
}

/** `document` with `copper` more coins in its purse. */
function refunded(document: CharacterDocument, copper: CopperValue): CharacterDocument {
  return withCoins(document, addCopper(document.inventory.coins, copper));
}

/** `document` with `cost` paid from its purse; coins that don't cover it are a caller's bug. */
function paidFor(document: CharacterDocument, cost: CopperValue): CharacterDocument {
  const coins = payCost(document.inventory.coins, cost);

  if (coins === undefined) {
    throw new TypeError('The coins do not cover the crafting cost the guard let by');
  }

  return withCoins(document, coins);
}

/** `document` with `days` more days worked on its project. */
function withDaysWorked(document: CharacterDocument, days: CraftDays): CharacterDocument {
  const project = projectOf(document);
  const daysDone = CraftProgress.parse(Math.min(CRAFT_DAYS_MAX, project.daysDone + days));

  return { ...document, build: { ...document.build, crafting: { ...project, daysDone } } };
}

/** `document` with its project finished on `check`: the item added and the rest paid, or the materials returned. */
function withFinished(document: CharacterDocument, check: CraftingCheck, inputs: EditInputs): CharacterDocument {
  const project = projectOf(document);
  const outcome = craftingOutcome(project, check);
  const cleared = withoutProject(document);

  if (outcome.result === CraftingResult.Lost) {
    return refunded(cleared, outcome.refund);
  }

  if (inputs.newItemId === undefined) {
    throw new TypeError('A made item needs the id its caller gives it');
  }

  const inventory = addItem(cleared.inventory, {
    id: inputs.newItemId,
    item: project.item,
    quantity: project.quantity,
    container: undefined,
  });

  return paidFor({ ...cleared, inventory }, outcome.pay);
}

/** `document` with a project started on the item the caller read from content, its materials paid. */
function withStarted(document: CharacterDocument, patch: CraftingPatch, { craft }: EditInputs): CharacterDocument {
  if (patch.field !== CharacterPatchField.StartCrafting || craft === undefined) {
    throw new TypeError('A started project needs the item the caller read from content');
  }

  const materials = craftingMaterials(craft.price);
  const crafting = { item: patch.item, ...craft, materials, daysDone: CraftProgress.parse(NO_DAYS) };

  return paidFor({ ...document, build: { ...document.build, crafting } }, materials);
}

/**
 * The document with the crafting edit `patch` made. The raw materials and the rest of the price are paid in the same
 * edit, and `apply` writes the ledger entry. The application guard decides whether the character may; a refusal that
 * got here is a caller's bug.
 */
export function withCraftingEdit(
  document: CharacterDocument,
  patch: CraftingPatch,
  inputs: EditInputs,
): CharacterDocument {
  const refusal = craftingRefusal(document, patch);

  if (refusal !== undefined) {
    throw new TypeError(`Crafting edit ${patch.field} is not allowed: ${refusal}`);
  }

  switch (patch.field) {
    case CharacterPatchField.StartCrafting: {
      return withStarted(document, patch, inputs);
    }

    case CharacterPatchField.WorkCrafting: {
      return withDaysWorked(document, patch.days);
    }

    case CharacterPatchField.FinishCrafting: {
      return withFinished(document, patch, inputs);
    }

    case CharacterPatchField.CancelCrafting: {
      return refunded(withoutProject(document), projectOf(document).materials);
    }

    default: {
      const unreachable: never = patch;
      throw new TypeError(`Unhandled crafting edit: ${JSON.stringify(unreachable)}`);
    }
  }
}
