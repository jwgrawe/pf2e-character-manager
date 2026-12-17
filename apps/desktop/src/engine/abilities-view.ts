/**
 * The character's actions, reactions and free actions as the abilities card lists them (docs/ux-direction.md): each with
 * its cost, traits, the modes it is used in, where it comes from, whether it can be used now and why not, its
 * frequency and the uses left, and the skill it rolls. Read from the engine's `characterActions`, so it is driven by the
 * content (feats, class features, items, conditions); nothing is special-cased per class. Pure: no I/O.
 */
import { abilityUseKey, characterActions } from '@pioneer/character/domain';
import type { CharacterDocument, CountedMaxima, StatisticSources } from '@pioneer/character/domain';
import type { MessageDescriptor } from '@pioneer/shared/kernel';

import { humanise } from './sheet-view';

export interface AbilityView {
  readonly id: string;
  readonly name: string;
  /** `one`, `two`, `three`, `free`, `reaction`; undefined for a passive ability. */
  readonly cost: string | undefined;
  readonly traits: ReadonlyArray<string>;
  readonly modes: ReadonlyArray<string>;
  /** `basic`, `skill`, `granted` (with `from`, the feat, feature or item that gives it) or `item`. */
  readonly origin: string;
  readonly from?: string;
  readonly status: 'available' | 'conditional' | 'unavailable';
  readonly reasons: ReadonlyArray<string>;
  /** "1 per day". */
  readonly frequency?: string;
  /** The uses left of a frequency the play state counts, with the key spending one names. */
  readonly uses?: { readonly key: string; readonly held: number; readonly max: number };
  /** The statistic it rolls (`skill:athletics`), shown with the sheet's breakdown, and its total. */
  readonly roll?: { readonly key: string; readonly total: number | undefined };
}

export interface AbilitiesInputs {
  readonly document: CharacterDocument;
  readonly sources: StatisticSources;
  readonly names: ReadonlyMap<string, string>;
  readonly counted: CountedMaxima;
  readonly english: (message: MessageDescriptor) => string;
}

const PERIODS: Readonly<Record<string, string>> = {
  turn: 'turn',
  round: 'round',
  minute: 'minute',
  'ten-minutes': '10 minutes',
  hour: 'hour',
  'twenty-four-hours': '24 hours',
  day: 'day',
  week: 'week',
  month: 'month',
  year: 'year',
  'polymorph-effect': 'form',
};

const COST_ORDER: Readonly<Record<string, number>> = { one: 0, two: 1, three: 2, reaction: 3, free: 4 };

/** Every action the character has, the ones its build and gear give first, then skill and basic actions, by name. */
export function abilitiesView({ document, sources, names, counted, english }: AbilitiesInputs): Array<AbilityView> {
  const actions = characterActions(document, sources, document.play.resources);
  const wanted = new Set(actions.map((action) => String(action.action)));
  const frequencies = new Map(
    sources.registry.packs
      .flatMap((pack) => pack.otherEntries)
      .flatMap((entry) => {
        const frequency = (entry.data as { readonly frequency?: { readonly max: number; readonly per: string } } | undefined)?.frequency;

        return wanted.has(String(entry.id)) && frequency !== undefined ? [[String(entry.id), frequency] as const] : [];
      }),
  );
  const spent = document.play.resources.uses as Readonly<Record<string, number | undefined>>;
  const seen = new Set<string>();

  const views = actions.flatMap((action): Array<AbilityView> => {
    const id = String(action.action);

    if (seen.has(id)) {
      return [];
    }

    seen.add(id);

    const frequency = frequencies.get(id);
    const key = String(abilityUseKey(action.action));
    const maximum = counted.uses.get(key as never);
    const origin = action.origin.kind;
    const from = action.origin.kind === 'granted' ? fromOf(action.origin.source, id, names) : undefined;
    const traits = sourcesTraits(sources, action.action);

    return [
      {
        id,
        name: names.get(id) ?? humanise(id),
        cost: action.cost === undefined ? undefined : String(action.cost),
        traits,
        modes: action.modes.map(String),
        origin,
        ...(from === undefined ? {} : { from }),
        status: action.status,
        reasons: action.reasons.map(english),
        ...(frequency === undefined ? {} : { frequency: `${String(frequency.max)} per ${PERIODS[frequency.per] ?? frequency.per}` }),
        ...(maximum === undefined ? {} : { uses: { key, max: Number(maximum.max), held: Math.max(0, Number(maximum.max) - Number(spent[key] ?? 0)) } }),
        ...(action.roll === undefined ? {} : { roll: { key: String(action.roll.selector), total: Number(action.roll.computed) } }),
      },
    ];
  });

  const rank = (view: AbilityView): number => (view.origin === 'granted' || view.origin === 'item' ? 0 : view.origin === 'skill' ? 1 : 2);

  return views.toSorted((left, right) => rank(left) - rank(right) || (COST_ORDER[left.cost ?? ''] ?? 5) - (COST_ORDER[right.cost ?? ''] ?? 5) || left.name.localeCompare(right.name));
}

/** The traits the content gives an action entry (`manipulate`, `flourish`). */
function sourcesTraits(sources: StatisticSources, id: unknown): ReadonlyArray<string> {
  const entry = sources.slots.lookup.entry(id as never);

  return (entry?.rollOptions ?? []).map(String).flatMap((option) => (option.startsWith('trait:') ? [option.slice('trait:'.length)] : []));
}

/** What gives a granted action: the entry whose rule element granted it, or the grant before it when the action is that entry. */
function fromOf(
  source: { readonly entry: unknown; readonly hops: ReadonlyArray<{ readonly kind: string; readonly by?: unknown }> },
  id: string,
  names: ReadonlyMap<string, string>,
): string | undefined {
  if (String(source.entry) !== id) {
    return names.get(String(source.entry));
  }

  const grant = source.hops.toReversed().find((hop) => hop.kind === 'grant' && String(hop.by) !== id);

  return grant === undefined ? undefined : names.get(String(grant.by));
}
