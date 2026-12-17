/**
 * The alignment traits Foundry's legacy entries still carry and the remaster retired (Player Core, "Alignment"; Monster
 * Core). `evil` and `good` become the traits the remaster put in their place, `unholy` and `holy`. `lawful` and
 * `chaotic` have no remaster counterpart, so they are dropped on purpose: no vocabulary entry and no backlog gap. A
 * value that is neither is returned as it is.
 */
const ALIGNMENT_TRAITS: ReadonlyMap<string, string | undefined> = new Map([
  ['evil', 'unholy'],
  ['good', 'holy'],
  ['lawful', undefined],
  ['chaotic', undefined],
]);

/** `values` with each alignment trait mapped to its remaster trait or dropped, and no trait repeated. */
export function remasterTraits(values: ReadonlyArray<string>): ReadonlyArray<string> {
  const mapped = values.flatMap((value) => {
    if (!ALIGNMENT_TRAITS.has(value)) {
      return [value];
    }

    const remastered = ALIGNMENT_TRAITS.get(value);

    return remastered === undefined ? [] : [remastered];
  });

  return [...new Set(mapped)];
}
