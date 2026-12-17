import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { capitalise } from '@pioneer/shared/utils';

import { focusEntry, SORCERER } from './focus-plan';
import type { Grant, Planned } from './focus-plan';
import type { Fields } from './translate-choice-reads';

/**
 * A sorcerer's bloodline: its feature's slug, its name, its tradition and its initial, advanced and greater bloodline
 * spells. A draconic bloodline's tradition is its exemplar's, so it has all four.
 */
export interface Bloodline {
  readonly slug: string;
  readonly name: string;
  readonly traditions: ReadonlyArray<string>;
  readonly initial: string;
  readonly advanced: string;
  readonly greater: string;
}

const DRACONIC = 'bloodline-draconic';
const DRACONIC_TRADITIONS = ['arcane', 'divine', 'occult', 'primal'];

function of(slug: string, tradition: string, spells: readonly [string, string, string]): Bloodline {
  const [initial, advanced, greater] = spells;

  return {
    slug,
    name: capitalise(slug.replace('bloodline-', '')),
    traditions: [tradition],
    initial,
    advanced,
    greater,
  };
}

export const BLOODLINES: ReadonlyArray<Bloodline> = [
  of('bloodline-aberrant', 'occult', ['tentacular-limbs', 'aberrant-whispers', 'unusual-anatomy']),
  of('bloodline-angelic', 'divine', ['angelic-halo', 'angelic-wings', 'celestial-brand']),
  of('bloodline-demonic', 'divine', ['gluttons-jaws', 'swamp-of-sloth', 'chthonian-wrath']),
  of('bloodline-diabolic', 'divine', ['diabolic-edict', 'embrace-the-pit', 'hellfire-plume']),
  {
    ...of(DRACONIC, 'arcane', ['flurry-of-claws', 'dragon-breath', 'dragon-wings']),
    traditions: DRACONIC_TRADITIONS,
  },
  of('bloodline-elemental', 'primal', ['elemental-toss', 'elemental-motion', 'elemental-blast']),
  of('bloodline-fey', 'primal', ['faerie-dust', 'fey-disappearance', 'fey-glamour']),
  of('bloodline-hag', 'occult', ['jealous-hex', 'horrific-visage', 'youre-mine']),
  of('bloodline-imperial', 'arcane', ['ancestral-memories', 'extend-blood-magic', 'arcane-countermeasure']),
  of('bloodline-undead', 'divine', ['undeaths-blessing', 'drain-life', 'grasping-grave']),
];

const SORCERER_DEDICATION = 'feat:sorcerer-dedication';
const CROSSBLOODED = { not: 'parent:granter:slug:crossblooded-evolution' };

/** The sorcerer's focus entry in `tradition`, holding while `predicate` does. */
function entryOf(tradition: string, predicate: ReadonlyArray<unknown>): Fields {
  return { ...focusEntry({ slug: SORCERER, tradition, attribute: 'cha' }), predicate };
}

function grant(spell: string, predicate: ReadonlyArray<unknown>): Grant {
  return { entry: SORCERER, spells: [spell], predicate };
}

/**
 * A sorcerer's bloodline: the sorcerer's focus entry in its tradition (a draconic bloodline's exemplar's) and its
 * initial bloodline spell, then its advanced and greater ones once the sorcerer takes Advanced and Greater Bloodline.
 * A bloodline Crossblooded Evolution joins grants none of its spells, as it grants none of its other benefits.
 */
export function bloodline({ slug, traditions, initial, advanced, greater }: Bloodline): Planned {
  return [
    ...traditions.map((tradition) =>
      entryOf(tradition, slug === DRACONIC ? [CROSSBLOODED, `draconic-exemplar:${tradition}`] : [CROSSBLOODED]),
    ),
    grant(initial, [CROSSBLOODED]),
    grant(advanced, [CROSSBLOODED, 'feat:advanced-bloodline']),
    grant(greater, [CROSSBLOODED, 'feat:greater-bloodline']),
  ];
}

/** A bloodline Sorcerer Dedication offers, and the tradition and initial spell it gives. */
interface Offered {
  readonly value: string;
  readonly label: string;
  readonly tradition: string;
  readonly initial: string;
  /** The facts that say the bloodline was picked: a draconic one also names its exemplar. */
  readonly picked: string;
}

const EXEMPLAR_FLAG = 'draconic-exemplar';

/** A bloodline's value in the pick: its slug, without `bloodline-`. */
const valueOf = (slug: string): string => slug.replace('bloodline-', '');

/** One entry per bloodline and, for a draconic one, per exemplar, as the exemplar sets the tradition. */
const OFFERED: ReadonlyArray<Offered> = BLOODLINES.flatMap(
  ({ slug, name, traditions, initial }): ReadonlyArray<Offered> => {
    const value = valueOf(slug);

    return traditions.map((tradition): Offered => ({
      value,
      label: name,
      tradition,
      initial,
      picked:
        traditions.length === 1 ? `${SORCERER_DEDICATION}:${value}` : `${SORCERER_DEDICATION}:${value}:${tradition}`,
    }));
  },
);

/** The bloodlines Sorcerer Dedication lists, each once. */
const LISTED = BLOODLINES.map(({ slug, name }) => ({ value: valueOf(slug), label: name }));

const DRACONIC_VALUE = valueOf(DRACONIC);

/**
 * Sorcerer Dedication: the bloodline the archetype picks, once for a draconic one, then the exemplar a draconic
 * bloodline asks for, which grants no ability of its own. The picks set `feat:sorcerer-dedication:<bloodline>` and, for
 * draconic, `feat:sorcerer-dedication:draconic:<tradition>`, which Basic Bloodline Spell reads.
 */
export const SORCERER_DEDICATION_RULES: Planned = [
  {
    key: RuleElementKey.ChoiceSet,
    flag: 'bloodline',
    rollOption: SORCERER_DEDICATION,
    prompt: 'Select a bloodline.',
    choices: LISTED,
  },
  {
    key: RuleElementKey.ChoiceSet,
    flag: EXEMPLAR_FLAG,
    rollOption: `${SORCERER_DEDICATION}:${DRACONIC_VALUE}`,
    prompt: 'Select an exemplar.',
    choices: DRACONIC_TRADITIONS.map((tradition) => ({ value: tradition, label: capitalise(tradition) })),
    predicate: [`${SORCERER_DEDICATION}:${DRACONIC_VALUE}`],
  },
];

/** Basic Bloodline Spell: the initial bloodline spell of the bloodline Sorcerer Dedication picked, in its tradition. */
export const BASIC_BLOODLINE_SPELL_RULES: Planned = OFFERED.flatMap(({ tradition, initial, picked }): Planned => {
  const predicate = [picked];

  return [entryOf(tradition, predicate), grant(initial, predicate)];
});
