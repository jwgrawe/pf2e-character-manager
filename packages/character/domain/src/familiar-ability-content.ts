import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import { ContentKind } from '@pioneer/rules/sdk';
import type {
  ContentId,
  ContentText,
  EntrySlug,
  FamiliarAbilityPrerequisite,
  FamiliarAbilityType,
  SlotKey,
} from '@pioneer/rules/sdk';

/** Every slot of the day's familiar and master abilities has a key that starts so: `familiar-ability:0`. */
export const FAMILIAR_ABILITY_PREFIX = 'familiar-ability:';

/** Whether `slot` is a familiar ability slot's key, whether or not the character has it. */
export function isFamiliarAbilityKey(slot: SlotKey): boolean {
  return slot.startsWith(FAMILIAR_ABILITY_PREFIX);
}

/** A familiar or master ability as a slot offers it: what it is, and what it needs. */
export interface FamiliarAbilityOption {
  readonly id: ContentId;
  readonly slug: EntrySlug;
  readonly name: ContentText;
  readonly type: FamiliarAbilityType;
  readonly prerequisites: ReadonlyArray<FamiliarAbilityPrerequisite>;
}

/** The abilities the loaded packs offer, in the order the packs list them. */
export interface FamiliarAbilityContent {
  readonly options: ReadonlyArray<FamiliarAbilityOption>;
  readonly bySlug: (slug: EntrySlug) => FamiliarAbilityOption | undefined;
}

/** Content already read, by registry: a registry's packs never change once loaded. */
const READ = new WeakMap<ContentRegistry, FamiliarAbilityContent>();

/** The registry's familiar and master abilities (the actions that carry `familiarAbility`); read once per registry. */
export function familiarAbilityContent(registry: ContentRegistry): FamiliarAbilityContent {
  const known = READ.get(registry);

  if (known !== undefined) {
    return known;
  }

  const options = registry.packs.flatMap((pack) =>
    pack.otherEntries.flatMap((entry): Array<FamiliarAbilityOption> =>
      entry.kind === ContentKind.Action && entry.data.familiarAbility !== undefined
        ? [
            {
              id: entry.id,
              slug: entry.slug,
              name: entry.name,
              type: entry.data.familiarAbility.type,
              prerequisites: entry.data.familiarAbility.prerequisites ?? [],
            },
          ]
        : [],
    ),
  );

  const bySlug = new Map(options.map((option) => [option.slug, option] as const));
  const read: FamiliarAbilityContent = { options, bySlug: (slug) => bySlug.get(slug) };
  READ.set(registry, read);

  return read;
}
