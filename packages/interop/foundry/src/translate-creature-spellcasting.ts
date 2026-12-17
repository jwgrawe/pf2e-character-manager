import { SpellPreparation } from '@pioneer/rules/rule-elements';
import { ContentKind, Uses } from '@pioneer/rules/sdk';
import type { ContentId } from '@pioneer/rules/sdk';
import { present } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { Count, itemSystem, Slug } from './creature-embedded';
import type { Embedded } from './creature-embedded';
import { bareName, reportUnresolved, resolveEmbedded } from './creature-references';
import { KindDataGapReason, report } from './kind-data-gaps';
import type { KindInput } from './kind-data-gaps';

/** A creature's `spellcastingEntry` items with the `spell` items placed in each, as spellcasting entries. */

const FoundrySpellcasting = z.looseObject({
  tradition: z.looseObject({ value: Slug }),
  prepared: z.looseObject({ value: Slug }),
  spelldc: z.looseObject({ dc: z.number(), value: z.number() }),
});

const SpellLocation = z.looseObject({
  value: Slug.nullish(),
  heightenedLevel: z.number().nullish(),
  uses: z.looseObject({ max: z.number() }).nullish(),
});

const FoundrySpell = z.looseObject({ level: Count, location: SpellLocation.default({}) });

const CONSTANT = 'constant';

const PREPARATIONS: ReadonlySet<string> = new Set(Object.values(SpellPreparation));

interface CastSpell {
  readonly spell: ContentId;
  readonly rank: number;
  readonly uses?: number;
  readonly constant?: true;
}

/** Whether the name's notes mark the spell constant: "Truesight (Constant)", "Fly (Constant) (Self Only)". */
function isConstant(name: string): boolean {
  return name.slice(bareName(name).length).toLowerCase().includes(CONSTANT);
}

function spellOf(item: Embedded, input: KindInput): CastSpell | undefined {
  const system = itemSystem(FoundrySpell, item, input);
  const constant = isConstant(item.name);
  const spell = system === undefined ? undefined : resolveEmbedded(item, ContentKind.Spell, input);

  if (system === undefined || spell === undefined) {
    if (system !== undefined) {
      reportUnresolved(item, 'spellcasting.spells', input);
    }

    return undefined;
  }

  const max = system.location.uses?.max;
  const uses = max === undefined ? undefined : Uses.safeParse(max).data;

  return {
    spell,
    rank: system.location.heightenedLevel ?? system.level.value,
    ...present({ uses }),
    ...present({ constant: constant ? (true as const) : undefined }),
  };
}

/** Whether a spell item sits in the entry with this id. */
function placedIn(item: Embedded, entry: string): boolean {
  const { location } = item.system;

  return typeof location === 'object' && location !== null && 'value' in location && location.value === entry;
}

function entryOf(entry: Embedded, items: ReadonlyArray<Embedded>, input: KindInput): object | undefined {
  const system = itemSystem(FoundrySpellcasting, entry, input);

  if (system === undefined) {
    return undefined;
  }

  if (!PREPARATIONS.has(system.prepared.value)) {
    report(input.log, {
      reason: KindDataGapReason.UnmappedValue,
      field: 'spellcasting.preparation',
      raw: { name: entry.name, preparation: system.prepared.value },
    });

    return undefined;
  }

  const { _id: id } = entry;
  const spells = items.filter((item) => item.type === 'spell' && placedIn(item, id));

  return {
    name: entry.name,
    tradition: system.tradition.value,
    preparation: system.prepared.value,
    dc: system.spelldc.dc,
    attack: system.spelldc.value,
    spells: spells.flatMap((item) => spellOf(item, input) ?? []),
  };
}

/** The creature's spellcasting, one entry per `spellcastingEntry` item. */
export function spellcastingOf(items: ReadonlyArray<Embedded>, input: KindInput): ReadonlyArray<object> {
  return items
    .filter((item) => item.type === 'spellcastingEntry')
    .flatMap((entry) => entryOf(entry, items, input) ?? []);
}
