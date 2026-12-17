import type { RuleInPlay } from '@pioneer/rules/engine';
import { RuleElement } from '@pioneer/rules/rule-elements';
import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import { CompanionKind, ContentKind, OriginHopKind, RuleIndex } from '@pioneer/rules/sdk';
import type { ContentId } from '@pioneer/rules/sdk';

import type { Companion } from './companion';
import { CompanionStatus } from './companion-status';
import type { CompanionsPlay } from './companion-status';

/**
 * The species of each live animal companion that is with its master and supporting: the Support Benefit of each lasts
 * until the start of the master's next turn, which clears `supporting` in play state.
 */
export function supportingSpecies(
  companions: ReadonlyArray<Companion>,
  play: CompanionsPlay,
): ReadonlyArray<ContentId> {
  return companions.flatMap((companion) => {
    const entry = play[companion.id];

    return companion.kind === CompanionKind.AnimalCompanion &&
      companion.archived === undefined &&
      entry?.supporting === true &&
      entry.status === CompanionStatus.Active
      ? [companion.form.species]
      : [];
  });
}

/**
 * The master's rules the Support Benefits of `species` put in play: each species' `supportRules`, with the companion as
 * their source so a breakdown reads "Animal companion: <species>". A species the content no longer holds gives none.
 */
export function supportRulesInPlay(registry: ContentRegistry, species: ReadonlyArray<ContentId>): Array<RuleInPlay> {
  const entries = registry.packs.flatMap((pack) => pack.otherEntries);

  return species.flatMap((id) => {
    const entry = entries.find((each) => each.id === id);

    if (entry?.kind !== ContentKind.CompanionSpecies) {
      return [];
    }

    return (entry.data.block.supportRules ?? []).flatMap((reference, rule): Array<RuleInPlay> => {
      const element = RuleElement.safeParse(reference);

      return element.success
        ? [
            {
              element: element.data,
              origin: {
                hops: [{ kind: OriginHopKind.Companion, companion: CompanionKind.AnimalCompanion, ability: id }],
                entry: id,
                sources: [...entry.sources],
              },
              rule: RuleIndex.parse(rule),
            },
          ]
        : [];
    });
  });
}
