import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { ContentKind } from '@pioneer/rules/sdk';
import type { ContentId } from '@pioneer/rules/sdk';
import { present } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { resolveUuid } from './entry-references';
import type { EntryReferences } from './entry-references';
import { kebab } from './foundry-flags';
import { fromFoundryFormula } from './foundry-formula';
import type { Fields } from './translate-choice-reads';

/**
 * Foundry's `GrantItem` and `Aura` as Pioneer's: which entry a grant names (by compendium UUID, or by a pick a
 * `ChoiceSet` stored), what it passes on, and the aura an effect makes around its bearer.
 */

function keyOf(raw: unknown): string {
  if (typeof raw !== 'object' || raw === null || !('key' in raw)) {
    return '';
  }

  return typeof raw.key === 'string' ? raw.key : '';
}

const GRANT_FIELDS_REPLACED: ReadonlySet<string> = new Set(['uuid', 'inMemoryOnly', 'onDeleteActions']);

/**
 * Foundry's delete actions, as a derived grant reads them. The granter side decides: `cascade` (the grant goes with
 * its granter) is a derived grant, `detach` (the grantee stays, as Prone after Unconscious) is not, and Foundry
 * defaults to `detach` for a physical item and `cascade` for anything else. The grantee side (`restrict`, `detach`:
 * whether the grantee can be removed alone) has no Pioneer meaning, as a granted entry is never removed alone;
 * `cascade` there (removing the grantee removes its granter) is kept for the backlog.
 */
const FoundryDeleteActions = z
  .strictObject({
    granter: z.enum(['cascade', 'detach', 'restrict']).optional(),
    grantee: z.enum(['cascade', 'detach', 'restrict']).optional(),
  })
  .optional();

/** The kinds Foundry files as physical items, whose grants detach from their granter unless they say otherwise. */
const PHYSICAL_KINDS: ReadonlySet<ContentKind> = new Set([
  ContentKind.Armor,
  ContentKind.Consumable,
  ContentKind.Equipment,
  ContentKind.Shield,
  ContentKind.Treasure,
  ContentKind.Weapon,
]);

/**
 * The kinds of entry whose grants of a physical item stay derived though Foundry's default detaches them: a
 * character's build (background, class feature, feat) is not taken apart while its holder plays, so the item it gave
 * goes with it only when the build changes. An effect or condition that grants one is as Foundry has it, detached.
 */
const BUILD_GRANTERS: ReadonlySet<ContentKind> = new Set([
  ContentKind.Ancestry,
  ContentKind.AncestryFeature,
  ContentKind.Archetype,
  ContentKind.Background,
  ContentKind.Class,
  ContentKind.ClassFeature,
  ContentKind.Feat,
  ContentKind.Heritage,
]);

/** Whether a grant of `item` with Foundry's `onDeleteActions` goes with its granter and only with it. */
function isDerivedGrant(
  deletes: unknown,
  { item, granter }: { readonly item?: ContentId | undefined; readonly granter?: ContentId | undefined },
  references: EntryReferences,
): boolean {
  const actions = FoundryDeleteActions.safeParse(deletes);

  if (!actions.success) {
    return false;
  }

  const kind = item === undefined ? undefined : references.kinds.get(item);
  const physical = kind !== undefined && PHYSICAL_KINDS.has(kind);
  const granterKind = granter === undefined ? undefined : references.kinds.get(granter);
  const isBuildGrant = granterKind !== undefined && BUILD_GRANTERS.has(granterKind);
  const onGranter = actions.data?.granter ?? (physical && !isBuildGrant ? 'detach' : 'cascade');

  return onGranter === 'cascade' && actions.data?.grantee !== 'cascade';
}

/**
 * A `GrantItem` naming its item by compendium UUID, granting the entry that UUID resolves to instead. Foundry's
 * `inMemoryOnly` (granted without being saved to the actor, as conditions grant theirs) has no Pioneer meaning: a
 * grant is always derived. An unresolved UUID, or delete actions a derived grant lacks, leave it as it is, so the
 * element fails and is kept for the backlog.
 */
export function withGrantedId<Raw>(raw: Raw, references: EntryReferences, granter?: ContentId): Raw | Fields {
  if (keyOf(raw) !== RuleElementKey.GrantItem || typeof raw !== 'object' || raw === null || !('uuid' in raw)) {
    return raw;
  }

  const deletes = 'onDeleteActions' in raw ? raw.onDeleteActions : undefined;
  const item = typeof raw.uuid === 'string' ? resolveUuid(references, raw.uuid) : undefined;

  if (item === undefined || !isDerivedGrant(deletes, { item, granter }, references)) {
    return raw;
  }

  const rest = Object.entries(raw).filter(([field]) => !GRANT_FIELDS_REPLACED.has(field));

  return { ...Object.fromEntries(rest), item };
}

/**
 * Foundry's alteration of a granted condition's value, `{ mode: override, property: badge-value, value: 2 }`, alone
 * on its grant. A value read from a pick or the item (`{item|...}`, `@item...`) is a string, which this does not take.
 */
const FoundryBadgeValue = z.tuple([
  z.strictObject({ mode: z.literal('override'), property: z.literal('badge-value'), value: z.number() }),
]);

/**
 * A `GrantItem` whose only alteration sets the granted condition's value, as the grant's `value`. Any other
 * alterations leave it as it is, so the element fails and is kept for the backlog.
 */
export function withGrantValue<Raw>(raw: Raw): Raw | Fields {
  if (keyOf(raw) !== RuleElementKey.GrantItem || typeof raw !== 'object' || raw === null || !('alterations' in raw)) {
    return raw;
  }

  const alterations = FoundryBadgeValue.safeParse(raw.alterations);

  if (!alterations.success) {
    return raw;
  }

  const { alterations: _replaced, ...rest } = raw;

  return { ...rest, value: alterations.data[0].value };
}

/** Foundry's grant of a `ChoiceSet`'s pick on the same item: `{item|flags.system.rulesSelections.doctrine}`. */
const SELECTION_UUID = /^\{item\|flags\.system\.rulesSelections\.(?<flag>[A-Za-z0-9]+)\}$/u;

/**
 * A `GrantItem` of a `ChoiceSet`'s pick, as Foundry names it by the pick's flag, granting `{ choice }` under the flag
 * `withTagQuery` gives it, when a `ChoiceSet` of the entry that translated declares that flag; without one the grant
 * would read a pick nothing asks for, so it is left for the backlog with its `ChoiceSet`. Delete actions are read as for
 * a granted id; a pick is no physical item.
 */
export function withChoiceGrant<Raw>(
  raw: Raw,
  references: EntryReferences,
  declared: ReadonlySet<string>,
): Raw | Fields {
  if (keyOf(raw) !== RuleElementKey.GrantItem || typeof raw !== 'object' || raw === null || !('uuid' in raw)) {
    return raw;
  }

  const flag = typeof raw.uuid === 'string' ? SELECTION_UUID.exec(raw.uuid)?.groups?.['flag'] : undefined;
  const deletes = 'onDeleteActions' in raw ? raw.onDeleteActions : undefined;
  const choice = flag === undefined ? undefined : kebab(flag);

  if (choice === undefined || !declared.has(choice) || !isDerivedGrant(deletes, {}, references)) {
    return raw;
  }

  const rest = Object.entries(raw).filter(([field]) => !GRANT_FIELDS_REPLACED.has(field));

  return { ...Object.fromEntries(rest), item: { choice } };
}

/** Foundry's `GrantItem` fields that only steer its sheet, or that Pioneer's derived grants do by themselves. */
const GRANT_SHEET_FIELDS: ReadonlySet<string> = new Set(['nestUnderGranter', 'reevaluateOnUpdate']);

/** A `preselectChoices`: the flag of the granted entry's `ChoiceSet`, and the value it starts with, per choice. */
const FoundryPreselected = z.record(z.string(), z.unknown());

/** A preselected value read from a pick of the item's own `ChoiceSet`: `{item|flags.system.rulesSelections.skill}`. */
const PRESELECTED_PICK = /^\{item\|flags\.system\.rulesSelections\.(?<flag>[A-Za-z0-9]+)\}$/u;

/**
 * A `GrantItem` whose `choices` read the pick of a `ChoiceSet` the entry declares as `{ choice }`. A read of a flag no
 * `ChoiceSet` declares is left as it is, so the element fails and is kept for the backlog.
 */
export function withPreselectedPicks<Raw>(raw: Raw, declared: ReadonlySet<string>): Raw | Fields {
  if (keyOf(raw) !== RuleElementKey.GrantItem || typeof raw !== 'object' || raw === null || !('choices' in raw)) {
    return raw;
  }

  const listed = FoundryPreselected.safeParse(raw.choices);

  if (!listed.success) {
    return raw;
  }

  const answers = Object.entries(listed.data).map(([flag, value]): [string, unknown] => {
    const read = typeof value === 'string' ? PRESELECTED_PICK.exec(value)?.groups?.['flag'] : undefined;
    const choice = read === undefined ? undefined : kebab(read);

    return [flag, choice !== undefined && declared.has(choice) ? { choice } : value];
  });

  return { ...raw, choices: Object.fromEntries(answers) };
}

/**
 * A `GrantItem` with its `flag` and the flags of its `preselectChoices` as `choices` in Pioneer's spelling (a slug), and without `nestUnderGranter`
 * (where the sheet files the granted item) and `reevaluateOnUpdate` (a Pioneer grant always follows its predicate);
 * any other element as it is.
 */
export function withGrantFields<Raw>(raw: Raw): Raw | Fields {
  if (keyOf(raw) !== RuleElementKey.GrantItem || typeof raw !== 'object' || raw === null) {
    return raw;
  }

  const fields = Object.entries(raw)
    .filter(([field]) => !GRANT_SHEET_FIELDS.has(field))
    .map(([field, value]): [string, unknown] => [
      field,
      field === 'flag' && typeof value === 'string' ? kebab(value) : value,
    ]);

  const preselected = FoundryPreselected.safeParse('preselectChoices' in raw ? raw.preselectChoices : undefined);

  if (!preselected.success) {
    return Object.fromEntries(fields);
  }

  const rest = fields.filter(([field]) => field !== 'preselectChoices');
  const choices = Object.entries(preselected.data).map(([flag, value]): [string, unknown] => [kebab(flag), value]);

  return { ...Object.fromEntries(rest), choices: Object.fromEntries(choices) };
}

/** An aura effect as Foundry writes it: the effect by compendium UUID, with who it reaches and when. */
const FoundryAuraEffect = z.looseObject({ uuid: z.string() });

/**
 * An `Aura` with its `radius` formula in Pioneer's reference spelling and each effect's `uuid` as the entry it
 * resolves to, `effect`. An effect that does not resolve leaves the aura as it is, so the element fails and is kept
 * for the backlog; any other element as it is.
 */
export function withAura<Raw>(raw: Raw, references: EntryReferences): Raw | Fields {
  if (keyOf(raw) !== RuleElementKey.Aura || typeof raw !== 'object' || raw === null) {
    return raw;
  }

  const radius = 'radius' in raw && typeof raw.radius === 'string' ? fromFoundryFormula(raw.radius) : undefined;
  const effects = 'effects' in raw ? resolvedEffects(raw.effects, references) : undefined;

  return {
    ...raw,
    ...present({ radius }),
    ...present({ effects }),
  };
}

/** An aura's effects with each `uuid` as the entry it resolves to; undefined when any does not, or it is no list. */
function resolvedEffects(listed: unknown, references: EntryReferences): ReadonlyArray<object> | undefined {
  if (!Array.isArray(listed)) {
    return undefined;
  }

  const effects: Array<object> = [];

  for (const each of listed) {
    const parsed = FoundryAuraEffect.safeParse(each);
    const effect = parsed.success ? resolveUuid(references, parsed.data.uuid) : undefined;

    if (!parsed.success || effect === undefined) {
      return undefined;
    }

    const { uuid: _replaced, ...rest } = parsed.data;
    effects.push({ effect, ...rest });
  }

  return effects;
}
