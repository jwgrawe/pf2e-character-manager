/**
 * Labelled manual adjustments ("+1 circumstance to Stealth — GM ruling", "−2 Hit Points — curse"). They are Pioneer
 * custom effects in the character: the engine applies each as a typed modifier, with the stacking rules, and lists it
 * in the breakdown. This module names what an adjustment can target, checks the targets of those the character has
 * (an unknown target is a problem, never ignored) and marks their breakdown lines "Manual: <label>". Pure: no I/O.
 */
import { activeCustomEffects } from '@pioneer/character/domain';
import type { CharacterDocument } from '@pioneer/character/domain';
import type { StatisticResult } from '@pioneer/rules/engine';
import { contentId, EntrySlug, PackId } from '@pioneer/rules/sdk';
import type { Origin, Selector } from '@pioneer/rules/sdk';

import type { SheetView } from './sheet-view';

/** The bonus and penalty types an adjustment can have; typed ones follow the stacking rules. */
export const ADJUSTMENT_TYPES = ['circumstance', 'status', 'item', 'untyped'] as const;

export type AdjustmentType = (typeof ADJUSTMENT_TYPES)[number];

/** What the player gives for a new adjustment. */
export interface AdjustmentInput {
  readonly label: string;
  readonly target: string;
  readonly value: number;
  readonly type: AdjustmentType;
  /** Why (a GM ruling, a curse); the label when absent. */
  readonly note?: string;
}

/** A statistic, or a group of them, an adjustment can change. */
export interface AdjustmentTarget {
  readonly key: string;
  readonly label: string;
  readonly group: string;
}

export interface AdjustmentView {
  readonly id: string;
  readonly label: string;
  readonly note: string;
  readonly enabled: boolean;
  readonly lines: ReadonlyArray<{ readonly target: string; readonly targetLabel: string; readonly value: number; readonly type: string }>;
  /** Why it changes nothing: a target the character has no statistic for. */
  readonly problem?: string;
}

/** The entry every custom effect's rule element sits on (`customEffectRules` in the character domain). */
const MANUAL_ENTRY = String(contentId(PackId.parse('character'), EntrySlug.parse('effect:custom-effects')));

/** Whether a breakdown line comes from a manual adjustment. */
export function isManualLine(origin: Origin | undefined): boolean {
  return origin !== undefined && String(origin.entry) === MANUAL_ENTRY;
}

/** Groups of statistics the engine's statistics name as domains, which a modifier can target as a whole. */
const DOMAIN_TARGETS: ReadonlyArray<AdjustmentTarget> = [
  { key: 'saving-throw', label: 'All saving throws', group: 'Groups' },
  { key: 'skill-check', label: 'All skill checks', group: 'Groups' },
  { key: 'attack-roll', label: 'All attack rolls', group: 'Groups' },
  { key: 'strike-damage', label: 'All Strike damage', group: 'Groups' },
  { key: 'all-speeds', label: 'All Speeds', group: 'Groups' },
];

/** Everything a manual adjustment can target on this sheet: its numbers, and groups of them. */
export function adjustmentTargets(view: SheetView): Array<AdjustmentTarget> {
  const targets: Array<AdjustmentTarget> = [
    { key: view.hp.key, label: 'Hit Points (maximum)', group: 'Defences' },
    { key: view.ac.key, label: 'Armor Class', group: 'Defences' },
    ...view.saves.map((save) => ({ key: save.key, label: save.label, group: 'Defences' })),
    { key: view.perception.key, label: 'Perception', group: 'Defences' },
    ...(view.speed === undefined ? [] : [{ key: view.speed.key, label: 'Speed', group: 'Other' }]),
    ...(view.classDc === undefined ? [] : [{ key: view.classDc.key, label: 'Class DC', group: 'Other' }]),
    ...view.skills.map((skill) => ({ key: skill.key, label: skill.label, group: 'Skills' })),
    ...view.spellcasting.flatMap((entry) => [
      { key: entry.attack.key, label: entry.attack.label, group: 'Spellcasting' },
      { key: entry.dc.key, label: entry.dc.label, group: 'Spellcasting' },
    ]),
    ...view.strikes.flatMap((strike) => [
      { key: strike.attack.key, label: strike.attack.label, group: 'Strikes' },
      ...(strike.damageBonus === undefined ? [] : [{ key: strike.damageBonus.key, label: strike.damageBonus.label, group: 'Strikes' }]),
    ]),
    ...DOMAIN_TARGETS,
  ];

  return [...new Map(targets.map((target) => [target.key, target])).values()];
}

/** The character's manual adjustments (custom effects nobody removed), with a problem for an unknown target. */
export function adjustmentViews(
  document: CharacterDocument,
  statistics: ReadonlyMap<Selector, StatisticResult>,
  targets: ReadonlyArray<AdjustmentTarget>,
): Array<AdjustmentView> {
  const known = new Map(targets.map((target) => [target.key, target.label]));

  return activeCustomEffects(document).map((effect) => {
    const lines = effect.lines.map((line) => ({
      target: String(line.target),
      targetLabel: known.get(String(line.target)) ?? String(line.target),
      value: Number(line.value),
      type: line.mode === 'set' ? 'set' : String(line.type ?? 'untyped'),
    }));
    const unknown = lines.filter((line) => !known.has(line.target) && !statistics.has(line.target as Selector));

    return {
      id: String(effect.id),
      label: String(effect.name),
      note: String(effect.reason),
      enabled: effect.enabled,
      lines,
      ...(unknown.length === 0
        ? {}
        : { problem: `targets ${unknown.map((line) => `"${line.target}"`).join(', ')}, which this character has no statistic for, so it changes nothing` }),
    };
  });
}
