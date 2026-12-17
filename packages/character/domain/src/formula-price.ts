import { CopperValue } from '@pioneer/rules/sdk';
import type { ContentLevel } from '@pioneer/rules/sdk';
import * as z from 'zod';

import data from './formula-price.json';

/** The levels a formula can be bought for: 0 to 20. */
const PRICED_LEVELS = 21;

/** What a formula costs by the level of the item it makes, in copper, level 0 first: Player Core's formula price table, as data like the income table (ADR-0064). */
const FormulaPriceTableSchema = z.strictObject({ copper: z.array(CopperValue).length(PRICED_LEVELS).readonly() });

const PRICES = FormulaPriceTableSchema.parse(data);

/** The price of a formula for an item of `level`; undefined past the table, where a formula can't be bought. */
export function formulaPrice(level: ContentLevel): CopperValue | undefined {
  return PRICES.copper[level];
}
