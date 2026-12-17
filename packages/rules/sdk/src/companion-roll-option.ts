import { companionRollOption, RollOption } from '@pioneer/rules/core';
import type { CompanionKind } from '@pioneer/rules/core';

import type { CompanionTier } from './companion-tier';

/**
 * The moment's companion facts are situational: absent reads as unknown, so a roll that does not say leaves a
 * benefit's line conditional. The tier is the build's, so it is known.
 */

/** The target is within the reach of the character's animal companion. */
export const IN_COMPANION_REACH: RollOption = RollOption.parse('target:in-companion-reach');

/** The target is threatened by the companion: it has the target in reach to attack it. */
export const THREATENED_BY_COMPANION: RollOption = RollOption.parse('target:threatened-by-companion');

/** The master is mounted on the companion (a Horse's mounted bonus). */
export const COMPANION_MOUNTED: RollOption = RollOption.parse('self:companion:mounted');

/**
 * A tier the companion of `kind` has reached, as a roll option the caller sets from the master's feats and a support
 * benefit's rule element reads: `self:companion:animal-companion:tier:nimble`. Known, so a tier not reached reads false.
 */
export function companionTierRollOption(kind: CompanionKind, tier: CompanionTier): RollOption {
  return RollOption.parse(`${companionRollOption(kind)}:tier:${tier}`);
}
