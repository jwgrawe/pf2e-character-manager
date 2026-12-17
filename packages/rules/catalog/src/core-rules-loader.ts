import type { PackContentsLoader } from '@pioneer/rules/rule-elements';

import { checkedLoader } from './checked-loader';
import { coreRulesPack } from './core-rules-packs';

/**
 * The `core-rules` pack alone. The web app reads this one pack (the statistics tool, the proficiency table), so it
 * reaches it here and not through `official-packs.ts`, whose imports pull every pack's JSON into a bundle.
 */
export const coreRulesLoader: PackContentsLoader = checkedLoader('core-rules', coreRulesPack);
