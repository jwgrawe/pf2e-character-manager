/**
 * Whether a breakdown line comes from a manual adjustment (a Pioneer custom effect). Kept apart from
 * `adjustments.ts`, with the entry id written out, so the sheet view (which the UI bundle imports) doesn't pull the
 * character domain into the UI bundle. `manual-line.test.ts` checks the id against the engine's.
 */
import type { Origin } from '@pioneer/rules/sdk';

/** `contentId('character', 'effect:custom-effects')`: the entry every custom effect's rule element sits on. */
export const MANUAL_ENTRY = 'f5657707-2300-53b2-8640-decba88d2772';

/** Whether a breakdown line comes from a manual adjustment. */
export function isManualLine(origin: Origin | undefined): boolean {
  return origin !== undefined && String(origin.entry) === MANUAL_ENTRY;
}
