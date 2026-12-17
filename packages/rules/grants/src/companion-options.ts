import { CompanionKind, companionRollOption, companionTierRollOption } from '@pioneer/rules/sdk';
import type { CompanionTier, RollOption } from '@pioneer/rules/sdk';

/**
 * `self:companion:<kind>` for each kind of companion the character has live, and
 * `self:companion:animal-companion:tier:<tier>` for each tier a live animal companion has reached.
 */
export function companionOptions(
  companions: ReadonlyArray<CompanionKind> | undefined,
  tiers: ReadonlySet<CompanionTier> | undefined,
): Array<RollOption> {
  const live = companions ?? [];
  const reached = live.includes(CompanionKind.AnimalCompanion) ? [...(tiers ?? [])].toSorted() : [];

  return [
    ...live.map((kind) => companionRollOption(kind)),
    ...reached.map((tier) => companionTierRollOption(CompanionKind.AnimalCompanion, tier)),
  ];
}
