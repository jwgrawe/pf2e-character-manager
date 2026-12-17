import { AnathemaTag, EntrySlug } from '@pioneer/rules/sdk';

/** By entry slug, so an action printed in several packs matches in each. A short allowlist on purpose: a wrong match would flag a legal action. */
const BREAKS: Readonly<Record<AnathemaTag, ReadonlySet<EntrySlug>>> = {
  [AnathemaTag.Lie]: new Set([EntrySlug.parse('action:lie')]),
  [AnathemaTag.CreateUndead]: new Set([
    EntrySlug.parse('feat:instant-army'),
    EntrySlug.parse('feat:instinctual-creation'),
  ]),
};

/** The anathema among `tags` that using the action with entry slug `slug` breaks; in the order of `tags`. */
export function brokenAnathema(
  slug: EntrySlug | undefined,
  tags: ReadonlyArray<AnathemaTag>,
): ReadonlyArray<AnathemaTag> {
  return slug === undefined ? [] : tags.filter((tag) => BREAKS[tag].has(slug));
}
