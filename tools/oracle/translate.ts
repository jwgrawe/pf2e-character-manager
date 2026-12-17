/**
 * Translates an Open Character Format character (the orc-2e pack's ids) into a golden spec over our packs, so the same
 * character can be built in both engines. Ids map by their last segment, the slug both games share (`orc-2e:feats.
 * fighter.double-slice` is our `feat:double-slice`); the few that differ are in `ALIASES`. Whatever has no counterpart
 * is reported, never dropped quietly: the oracle prints it beside the character's differences.
 */
import { itemContent } from '@pioneer/character/domain';
import type { GoldenItem, GoldenPick, GoldenSpec } from '@pioneer/character/domain/testing';
import type { ContentRegistry } from '@pioneer/rules/rule-elements';

/** An OCF pick: the option and the picks nested under it. */
interface OcfPick {
  readonly option: string;
  readonly choices?: OcfChoices;
}

type OcfChoices = Readonly<Record<string, ReadonlyArray<OcfPick>>>;

interface OcfFeature {
  readonly id: string;
  readonly item: string;
  readonly choices?: OcfChoices;
}

interface OcfItem {
  readonly id: string;
  readonly item: string;
  readonly equipped?: boolean;
  readonly quantity?: number;
  readonly templates?: ReadonlyArray<string>;
  readonly state?: { readonly invested?: boolean };
}

/** The part of an OCF character file the translation reads. */
export interface OcfCharacter {
  readonly id: string;
  readonly values?: Readonly<Record<string, unknown>>;
  readonly features?: ReadonlyArray<OcfFeature>;
  readonly inventory?: ReadonlyArray<OcfItem>;
  readonly choices?: OcfChoices;
}

export interface Translation {
  readonly spec: GoldenSpec;
  /** What the translation could not carry over, as `<choice>: <option>`. */
  readonly untranslated: ReadonlyArray<string>;
}

const PACK = 'orc-2e:';

/** OCF options whose last segment is not our slug or name: OCF's option to the value our slot offers. */
const ALIASES: Readonly<Record<string, string>> = {
  // Druidic orders, rogue rackets, bard muses, wizard schools and theses, sorcerer bloodlines, oracle mysteries,
  // witch patrons, barbarian instincts, ranger edges, investigator methodologies, swashbuckler styles, alchemist fields
  // and cleric doctrines: OCF names the option, we name the class feature.
  'orc-2e:classes.druid.orders.storm': 'storm-order',
  'orc-2e:classes.rogue.rackets.thief': 'thief',
  'orc-2e:classes.bard.muses.maestro': 'maestro',
  'orc-2e:classes.wizard.schools.battle-magic': 'school-of-battle-magic',
  'orc-2e:classes.wizard.theses.spell-substitution': 'spell-substitution',
  'orc-2e:classes.sorcerer.bloodlines.draconic': 'bloodline-draconic',
  'orc-2e:classes.oracle.mysteries.cosmos': 'cosmos',
  'orc-2e:classes.witch.patrons.spinner-of-threads': 'spinner-of-threads',
  'orc-2e:classes.barbarian.instincts.fury': 'fury-instinct',
  'orc-2e:classes.ranger.edges.flurry': 'flurry',
  'orc-2e:classes.alchemist.fields.bomber': 'bomber',
  'orc-2e:classes.cleric.doctrines.cloistered-cleric': 'cloistered-cleric',
  'orc-2e:classes.champion.causes.justice': 'justice',
  'forensic-medicine': 'forensic-medicine-methodology',
  // Bare options a feat's choice names: Wizard Dedication's school, Order Explorer's order.
  'battle-magic': 'school-of-battle-magic',
  leaf: 'leaf-order',
};

/** Items whose OCF slug is not ours: OCF's slug to ours. */
const ITEM_ALIASES: Readonly<Record<string, string>> = {
  'dwarven-waraxe': 'dwarven-war-axe',
};

/** Our slug, less its kind, for the item an OCF id names: `orc-2e:weapons.dwarven-waraxe` is `dwarven-war-axe`. */
export function itemSlug(id: string): string {
  const last = id.split('.').at(-1) ?? id;

  return ITEM_ALIASES[last] ?? last;
}

/** Item kinds by the segment OCF files them under; gear and consumables carry no number the oracle compares. */
const ITEM_KINDS: Readonly<Record<string, string>> = {
  weapons: 'weapon',
  armor: 'armor',
  shields: 'shield',
  worn: 'equipment',
  held: 'equipment',
};

/** Root kinds by OCF's segment: the slot's value names its kind. */
const ROOT_KINDS: Readonly<Record<string, string>> = {
  ancestries: 'ancestry',
  heritages: 'heritage',
  backgrounds: 'background',
  classes: 'class',
};

/** The packs an item is looked for in, in order: a name in two is the first's. */
const ITEM_PACKS = ['player-core', 'player-core-2', 'gm-core', 'guns-and-gears'];

const ATTRIBUTES = new Set(['str', 'dex', 'con', 'int', 'wis', 'cha']);

/** Rune templates: OCF's template to the rune a golden item carries. */
const RUNES: Readonly<Record<string, Partial<NonNullable<GoldenItem['runes']>>>> = {
  'orc-2e:runes.weapon-potency-1': { potency: 1 },
  'orc-2e:runes.weapon-potency-2': { potency: 2 },
  'orc-2e:runes.weapon-potency-3': { potency: 3 },
  'orc-2e:runes.striking': { striking: 1 },
  'orc-2e:runes.greater-striking': { striking: 2 },
  'orc-2e:runes.major-striking': { striking: 3 },
  'orc-2e:runes.armor-potency-1': { potency: 1 },
  'orc-2e:runes.armor-potency-2': { potency: 2 },
  'orc-2e:runes.armor-potency-3': { potency: 3 },
  'orc-2e:runes.resilient': { resilient: 1 },
  'orc-2e:runes.greater-resilient': { resilient: 2 },
  'orc-2e:runes.major-resilient': { resilient: 3 },
};

/** The value our slot offers for an OCF option, or undefined when it names nothing we can pick (a spell). */
function valueOf(option: string): string | undefined {
  const alias = ALIASES[option];

  if (alias !== undefined) {
    return alias;
  }

  const skill = /^skill\.(lore\.)?([a-z-]+)$/u.exec(option);

  if (skill !== null) {
    return `skill:${skill[1] === undefined ? '' : 'lore:'}${skill[2]}`;
  }

  if (!option.startsWith(PACK)) {
    // A bare option: an attribute, a weapon group (`group.sword`), a terrain, a font.
    return option.replace(/^group\./u, '');
  }

  const path = option.slice(PACK.length).split('.');
  const [kind] = path;
  const slug = path.at(-1);

  if (kind === 'spells' || kind === 'consumables' || slug === undefined) {
    return undefined;
  }

  if (kind === 'boosts') {
    return slug;
  }

  const root = ROOT_KINDS[kind ?? ''];

  return root !== undefined && path.length === 2 ? `${root}:${slug}` : slug;
}

/** A pattern over a slot's name for the entry `slug` names: `natural-ambition` finds the "Natural Ambition" slot. */
function named(slug: string): RegExp {
  return new RegExp(slug.replace(/-/gu, '.'), 'iu');
}

/**
 * The slot a choice's picks go in, as golden picks name it; undefined lets the first slot that offers the value take
 * it. `owner` is the feature the choice is on (`ancestry`, `background`, `class`, `character`) or, for a nested
 * choice, the slug of the option it hangs off.
 */
function slotOf(owner: { readonly id: string; readonly slug: string; readonly nested: boolean }, choice: string) {
  if (owner.nested) {
    return named(choice.startsWith(PACK) ? (choice.split('/')[0]?.split('.').at(-1) ?? owner.slug) : owner.slug);
  }

  if (choice === 'heritage') {
    return 'heritage';
  }

  if (owner.id === 'ancestry' && choice === 'boosts') {
    return /^boost:1:ancestry/u;
  }

  if (owner.id === 'background') {
    return choice === 'boost' || choice === 'free-boost' ? /^boost:1:background/u : named(owner.slug);
  }

  if (owner.id === 'class') {
    if (choice === 'key-attribute') {
      return /^boost:1:class/u;
    }

    if (choice === 'skills') {
      return /^skill-training/u;
    }

    return choice === 'class-skill' ? named(owner.slug) : undefined;
  }

  if (choice === 'free-boosts') {
    return /^boost:1:free/u;
  }

  const levelled = /^boosts-(\d+)$/u.exec(choice);

  return levelled === null ? undefined : new RegExp(`^boost:${levelled[1]}:free`, 'u');
}

/** Choices that pick spells or formulas: nothing the oracle compares reads them. */
function spellChoice(choice: string): boolean {
  return /spell|cantrip|formula|repertoire|spellbook|curriculum|familiar/u.test(choice);
}

/** A pick and the choice it answers, which orders it. */
interface Placed {
  readonly pick: GoldenPick;
  readonly choice: string;
}

function picksOf(
  owner: { readonly id: string; readonly slug: string; readonly nested: boolean },
  choices: OcfChoices | undefined,
  out: Array<Placed>,
  missed: Array<string>,
): void {
  for (const [choice, picks] of Object.entries(choices ?? {})) {
    for (const pick of picks) {
      // An ancestry's `standard` boosts are its fixed ones, which our ancestry gives itself; its `free` pick follows.
      if (pick.option === 'standard') {
        picksOf(owner, { boosts: pick.choices?.['free'] ?? [] }, out, missed);
        continue;
      }

      const value = valueOf(pick.option);

      if (value === undefined) {
        if (!spellChoice(choice) && !pick.option.startsWith(`${PACK}spells.`)) {
          missed.push(`${choice}: ${pick.option}`);
        }
      } else {
        const slot = slotOf(owner, choice);

        out.push({ pick: slot === undefined ? { value } : { slot, value }, choice });
      }

      const slug = pick.option.split('.').at(-1) ?? pick.option;

      picksOf({ id: owner.id, slug, nested: true }, pick.choices, out, missed);
    }
  }
}

/**
 * Where a pick goes in the order: boosts, then picks for a named slot, then feats (general feats first, as a general
 * slot also takes a skill feat), then the rest. A class feature's pick of a feat (Voice of Nature's Plant Empathy)
 * comes after the feats, so a class feat slot that offers it too takes the class feat the character picked there.
 */
function order({ pick, choice }: Placed): number {
  if (ATTRIBUTES.has(pick.value) && pick.slot !== undefined) {
    return 0;
  }

  if (pick.slot !== undefined) {
    return 1;
  }

  if (choice.startsWith('general-feat')) {
    return 2;
  }

  return /-feat-\d+$/u.test(choice) ? 3 : 4;
}

function itemOf(registry: ContentRegistry, item: OcfItem, missed: Array<string>): GoldenItem | undefined {
  const path = item.item.startsWith(PACK) ? item.item.slice(PACK.length).split('.') : [];
  const kind = ITEM_KINDS[path[0] ?? ''];
  const slug = path.length === 0 ? undefined : itemSlug(item.item);

  if (kind === undefined || slug === undefined) {
    return undefined;
  }

  const entries = [...itemContent(registry).values()].filter((entry) => String(entry.slug).endsWith(`:${slug}`));
  const pack = ITEM_PACKS.find((each) => entries.some((entry) => String(entry.pack) === each));
  const entry = entries.find((each) => String(each.pack) === pack);

  if (entry === undefined) {
    missed.push(`item: ${item.item}`);

    return undefined;
  }

  const runes = (item.templates ?? []).reduce<NonNullable<GoldenItem['runes']>>((all, template) => {
    const rune = RUNES[template];

    if (rune === undefined) {
      missed.push(`rune: ${template}`);
    }

    return { ...all, ...rune };
  }, {});
  const hands = (entry.data as { usage?: { hands?: string } }).usage?.hands === 'two' ? 'held2' : 'held1';
  const carry: GoldenItem['carry'] =
    item.equipped !== true ? 'stowed' : kind === 'weapon' || kind === 'shield' ? hands : 'worn';

  return {
    slug: `${String(entry.pack)}/${String(entry.slug)}`,
    carry,
    ...(item.state?.invested === true ? { invested: true as const } : {}),
    ...(item.quantity === undefined ? {} : { quantity: item.quantity }),
    ...(Object.keys(runes).length === 0 ? {} : { runes }),
  };
}

/** `character` as a golden spec over `registry`, and what of it has no counterpart. */
export function translate(registry: ContentRegistry, character: OcfCharacter): Translation {
  const missed: Array<string> = [];
  const picks: Array<Placed> = [];
  const features = character.features ?? [];
  const ancestry = features.find((feature) => feature.id === 'ancestry');

  for (const feature of features) {
    const root = valueOf(feature.item);
    const slug = feature.item.split('.').at(-1) ?? feature.item;

    if (feature.id !== 'ancestry' && root !== undefined) {
      picks.push({ pick: { slot: feature.id, value: root }, choice: feature.id });
    }

    picksOf({ id: feature.id, slug, nested: false }, feature.choices, picks, missed);
  }

  picksOf({ id: 'character', slug: character.id, nested: false }, character.choices, picks, missed);

  for (const [key, count] of Object.entries(character.values ?? {})) {
    const increase = /^orc-2e:skills\.(lore\.)?([a-z-]+)\.increases$/u.exec(key);

    if (increase !== null) {
      const skill = `skill:${increase[1] === undefined ? '' : 'lore:'}${increase[2]}`;

      for (let index = 0; index < Number(count); index += 1) {
        picks.push({ pick: { slot: /^skill-increase/u, value: skill }, choice: 'skill-increase' });
      }
    }
  }

  const items = (character.inventory ?? []).flatMap((item) => itemOf(registry, item, missed) ?? []);
  const level = character.values?.['orc-2e:level'];

  return {
    spec: {
      name: character.id,
      level: typeof level === 'number' ? level : 1,
      ancestry: valueOf(ancestry?.item ?? '') ?? '',
      picks: [...picks].sort((left, right) => order(left) - order(right)).map(({ pick }) => pick),
      items,
    },
    untranslated: missed,
  };
}
