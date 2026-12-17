/**
 * The `inflicts:<condition>` options Foundry's content misspells, each with the condition slug it means, so a line
 * that reads one is settled by the check that states the right one.
 */
const MISSPELT: ReadonlyMap<string, string> = new Map([
  ['inflicts:immobolized', 'inflicts:immobilized'],
  ['inflicts:paralysis', 'inflicts:paralyzed'],
]);

/** `option` with a misspelt `inflicts:<condition>` corrected; any other option as it is. */
export function inflictedSpelling(option: string): string {
  return MISSPELT.get(option) ?? option;
}
