/**
 * The owner's homebrew test cases HB-1 to HB-5 (docs/homebrew-test-cases.md), end to end: the example sources in
 * `content/homebrew-examples/our-campaign` are compiled with the homebrew compiler, registered beside the core rules
 * and Player Core, and a gnome wizard takes them through the services the app uses (`CharacterService` for the build
 * and inventory, `PlayService` for the daily mode). Each test then reads the sheet as the app derives it.
 */
import { beforeAll, describe, expect, test } from 'bun:test';
import path from 'node:path';

import { CharacterService, InMemoryCharacterRepository, PlayService } from '@pioneer/character/application';
import {
  CharacterCommand,
  characterDefences,
  characterGrants,
  characterInnate,
  characterSpellcasting,
  characterStatisticInputs,
  characterStatistics,
  DEITY_SLOT,
  equippedRules,
  INVESTED_MAX,
  investedCount,
  itemContent,
  ItemQuantity,
  preparedReads,
  preparedSlots,
  rollSetup,
  slotContent,
  spellContent,
} from '@pioneer/character/domain';
import type {
  Character,
  CharacterDocument,
  CharacterPatch,
  PlayCommand,
  StatisticSources,
} from '@pioneer/character/domain';
import { CharacterBuilder } from '@pioneer/character/domain/testing';
import { LineStatusKind } from '@pioneer/rules/engine';
import type { BreakdownLine, StatisticResult, StatisticValue } from '@pioneer/rules/engine';
import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import { AncestryId, ContentId, contentId, EntrySlug, PackId, Selector, SlotKey } from '@pioneer/rules/sdk';
import { FIRST_VERSION, fixedClock, ValidationError } from '@pioneer/shared/kernel';
import type { Version } from '@pioneer/shared/kernel';

import { compileHomebrew, formatProblem } from './compile-homebrew';
import type { HomebrewSource } from './compile-homebrew';
import { officialContent, readHomebrewSource } from './node';

const EXAMPLES = path.join(import.meta.dir, '../../../../content/homebrew-examples/our-campaign');
const LEVEL = 5;

const id = (pack: string, slug: string): ContentId =>
  ContentId.parse(contentId(PackId.parse(pack), EntrySlug.parse(slug)));
const official = (slug: string): ContentId => id('player-core', slug);
const homebrew = (slug: string): ContentId => id('our-campaign', slug);

const GNOME = official('ancestry:gnome');
const ANCESTRY_FEAT_1 = SlotKey.parse(`${GNOME}:0`);
const ANCESTRY_FEAT_5 = SlotKey.parse(`${GNOME}:2`);
const SLIME = homebrew('equipment:gloam-pet-slime');
/** The slime's mode toggle: its second rule element. */
const SLIME_MODE = `${SLIME}:1`;

let source: HomebrewSource;
let registry: ContentRegistry;
let characters: CharacterService;
let play: PlayService;
let character: Character;
let revision: Version;

const clock = fixedClock('2026-12-17T10:00:00Z');

/** One build or inventory edit through the character service, as the app makes it. */
async function patch(edit: CharacterPatch): Promise<void> {
  ({ character } = await characters.patch(character.ownerId, character.id, {
    expectedVersion: character.version,
    patch: edit,
  }));
}

/** One play edit (a toggle) through the play service. */
async function playEdit(command: PlayCommand): Promise<void> {
  ({ revision } = await play.patch(character.ownerId, character.id, { expectedRevision: revision, command }));
  character = await characters.get(character.ownerId, character.id);
}

/** The refusal an edit meets, or undefined when it is accepted. */
async function refusal(edit: CharacterPatch): Promise<ValidationError | undefined> {
  try {
    await patch(edit);

    return undefined;
  } catch (error) {
    if (error instanceof ValidationError) {
      return error;
    }

    throw error;
  }
}

/** What the sheet derives from: the content, its slot reads and the character's inputs. */
function sourcesOf(document: CharacterDocument): StatisticSources {
  const slots = slotContent(registry);

  return { registry, slots, inputs: characterStatisticInputs(registry, document, { slots }), variants: [] };
}

function sheet(document = character.document): ReadonlyMap<Selector, StatisticResult> {
  return characterStatistics(document, sourcesOf(document));
}

function value(statistics: ReadonlyMap<Selector, StatisticResult>, selector: string): StatisticValue {
  const result = statistics.get(Selector.parse(selector));

  if (result?.ok !== true) {
    throw new Error(`${selector} has no value: ${JSON.stringify(result)}`);
  }

  return result;
}

function total(statistics: ReadonlyMap<Selector, StatisticResult>, selector: string): number {
  return Number(value(statistics, selector).total);
}

/** A line as the sheet shows it: label, type, value and status. */
function shown({ modifier, value: amount, status }: BreakdownLine): string {
  const label = 'text' in modifier.label ? String(modifier.label.text) : 'entry' in modifier.label ? 'entry' : '?';

  return `${label}: ${modifier.type} ${amount} ${status.kind}`;
}

/** The lines of `selector` an example's homebrew gives, as shown. */
function homebrewLines(statistics: ReadonlyMap<Selector, StatisticResult>, selector: string): Array<string> {
  return value(statistics, selector)
    .lines.filter(({ modifier }) => 'text' in modifier.label)
    .map(shown);
}

function attribute(document: CharacterDocument, slug: 'cha' | 'int'): number {
  return sourcesOf(document).inputs.attributes.get(slug);
}

beforeAll(async () => {
  source = await readHomebrewSource(EXAMPLES);
  registry = await officialContent(['core-rules', 'player-core']);
  const compiled = compileHomebrew(source, registry);

  if (!compiled.ok) {
    throw new Error(compiled.problems.map(formatProblem).join('\n'));
  }

  registry.register(compiled.pack);

  const content = { registry: async (): Promise<ContentRegistry> => registry };
  const repository = new InMemoryCharacterRepository();
  characters = new CharacterService(repository, content, clock);
  play = new PlayService(repository, content, clock);

  const built = new CharacterBuilder()
    .named('Fizzwidget')
    .withAncestry(AncestryId.parse(GNOME))
    .picking('class', official('class:wizard'))
    .picking('boost:1:class:0', 'int')
    .atLevel(LEVEL)
    .build();

  character = await repository.insert(built, { actor: built.ownerId, command: CharacterCommand.CreateCharacter });
  revision = FIRST_VERSION;
}, 60_000);

describe('the example homebrew', () => {
  test('compiles with no problem, HB-5 included: a text-only entry is valid content', () => {
    const compiled = compileHomebrew(source, registry);

    expect(compiled.ok ? [] : compiled.problems).toEqual([]);
  });
});

describe('HB-1: an ancestry feat granting an existing spell as an innate cantrip', () => {
  test('electric arc is in an innate primal entry, cast as a cantrip at half the level rounded up', async () => {
    await patch({ field: 'selectSlot', slot: ANCESTRY_FEAT_1, selection: homebrew('feat:spark-of-the-first-world') });

    const entries = characterSpellcasting(characterGrants(character.document, slotContent(registry)));
    const [innate] = characterInnate(entries, spellContent(registry), character.document.level);

    expect(innate?.entry).toMatchObject({
      slug: 'spark-first-world',
      tradition: 'primal',
      preparation: 'innate',
      attribute: 'cha',
    });
    expect(innate?.spells.map(({ spell, rank }) => `${String(spell.name)} ${rank}`)).toEqual(['Electric Arc 3']);
  });

  test("it uses the entry's own spell attack and DC: Charisma and the spellcasting rank", () => {
    const statistics = sheet();
    const cha = attribute(character.document, 'cha');
    const trained = 2 + LEVEL;

    expect(total(statistics, 'spell-attack:spark-first-world')).toBe(cha + trained);
    expect(total(statistics, 'spell-dc:spark-first-world')).toBe(10 + cha + trained);
  });
});

describe('HB-2: an ancestry feat adding a modified homebrew spell to the Wizard spellbook', () => {
  const FROST = homebrew('spell:breathe-frost');
  const FIRST = SlotKey.parse('prepared:wizard:1:0');
  const THIRD = SlotKey.parse('prepared:wizard:3:0');

  test('the spell is a copy of Breathe Fire, edited: uncommon, cold, a 20-foot cone', () => {
    const frost = spellContent(registry).spell(FROST);

    expect(frost).toMatchObject({ rarity: 'uncommon', rank: 1, cantrip: false });
    const entry = registry.packs.flatMap(({ otherEntries }) => otherEntries).find(({ id: each }) => each === FROST);

    expect(entry).toMatchObject({
      data: { area: { shape: 'cone', size: 20 }, damage: [{ damageType: 'cold', formula: '2d6' }] },
    });
  });

  test('before the feat, preparing it is refused: it is uncommon and the wizard has no access', async () => {
    const refused = await refusal({ field: 'selectSlot', slot: FIRST, selection: FROST });

    expect(refused?.issues.map(({ message }) => message.key)).toEqual(['character.validation.spellNoAccess']);
  });

  test('after the feat it is offered in arcane prepared slots: prepared at rank 1, heightened at rank 3', async () => {
    await patch({ field: 'selectSlot', slot: ANCESTRY_FEAT_5, selection: homebrew('feat:frostbreath-lineage') });
    await patch({ field: 'selectSlot', slot: FIRST, selection: FROST });
    await patch({ field: 'selectSlot', slot: THIRD, selection: FROST });

    const slots = preparedSlots(character.document, preparedReads(character.document, slotContent(registry)));
    const prepared = slots.filter(({ pick }) => pick?.id === FROST);

    const shownSlots = prepared.map(({ key, entry, tradition, castRank }) => [
      String(key),
      String(entry),
      tradition,
      Number(castRank),
    ]);

    expect(shownSlots).toEqual([
      [FIRST, 'wizard', 'arcane', 1],
      [THIRD, 'wizard', 'arcane', 3],
    ]);
    expect(character.document.build.spellAccess).toEqual([]);
  });

  test("it is cast with the Wizard's spell attack and DC: Intelligence and the spellcasting rank", () => {
    const statistics = sheet();
    const int = attribute(character.document, 'int');

    expect(total(statistics, 'spell-dc:wizard')).toBe(10 + int + 2 + LEVEL);
  });
});

describe('HB-3: the "pet slime" invested item with daily modes', () => {
  const DECEPTION = Selector.parse('skill:deception');
  const MIRROR_WILL = 'Gloam (Mirror Skin) against mental effects: item 1';
  const STICKY = 'Gloam (Sticky Skin) against being grabbed or restrained: item 1';

  function deceptionRank(document = character.document): string | undefined {
    return sourcesOf(document).inputs.ranks.get(DECEPTION);
  }

  test('before investing: no weakness, no Deception, no lines', async () => {
    await patch({ field: 'giftItem', item: SLIME, quantity: ItemQuantity.parse(1) });
    const line = character.document.inventory.items.find(({ item }) => item === SLIME);
    await patch({ field: 'carryItem', id: line?.id ?? '', carry: { state: 'worn' } } as CharacterPatch);

    expect(characterDefences(character.document, sourcesOf(character.document)).weaknesses).toEqual([]);
    expect(deceptionRank()).toBeUndefined();
    expect(homebrewLines(sheet(), 'save:will')).toEqual([]);
  });

  test('investing counts against the investiture limit and applies weakness to fire 1', async () => {
    const line = character.document.inventory.items.find(({ item }) => item === SLIME);
    await patch({ field: 'investItem', id: line?.id ?? '', invested: true } as CharacterPatch);

    expect(Number(investedCount(character.document.inventory.items))).toBe(1);
    expect(Number(INVESTED_MAX)).toBe(10);

    const [weakness] = characterDefences(character.document, sourcesOf(character.document)).weaknesses;
    expect(weakness).toMatchObject({ type: 'fire', value: 1, status: { kind: 'applied' } });
  });

  test('Mirror Skin (on by default): trained in Deception, a conditional +1 to Will against mental', () => {
    const statistics = sheet();
    const cha = attribute(character.document, 'cha');

    expect(deceptionRank()).toBe('trained');
    expect(total(statistics, 'skill:deception')).toBe(cha + 2 + LEVEL);
    expect(homebrewLines(statistics, 'save:will')).toEqual([
      `${MIRROR_WILL} ${LineStatusKind.Conditional}`,
      `${STICKY} ${LineStatusKind.Inactive}`,
    ]);
    expect(homebrewLines(statistics, 'save:fortitude')).toEqual([`${STICKY} inactive`]);
  });

  test('the conditional Will line applies against a mental effect, and only then', () => {
    const sources = sourcesOf(character.document);
    const plain = rollSetup(character.document, sources, { selector: Selector.parse('save:will'), chosen: new Set() });
    const mental = rollSetup(character.document, sources, {
      selector: Selector.parse('save:will'),
      chosen: new Set(),
      context: { traits: ['mental'] } as never,
    });

    expect(Number(mental?.statistic.total)).toBe(Number(plain?.statistic.total) + 1);
    expect(plain?.conditional.map(shown)).toEqual([`${MIRROR_WILL} ${LineStatusKind.Conditional}`]);
  });

  test('switching to Sticky Skin in play: Deception is untrained, every save shows the grab line', async () => {
    await playEdit({ field: 'setToggle', toggle: SLIME_MODE, state: { on: true, suboption: 'sticky' } } as PlayCommand);
    const statistics = sheet();

    expect(deceptionRank()).toBeUndefined();
    expect(total(statistics, 'skill:deception')).toBe(attribute(character.document, 'cha'));
    expect(homebrewLines(statistics, 'save:will')).toEqual([`${MIRROR_WILL} inactive`, `${STICKY} conditional`]);
    expect(homebrewLines(statistics, 'save:reflex')).toEqual([`${STICKY} conditional`]);

    const sources = sourcesOf(character.document);
    const fortitude = Selector.parse('save:fortitude');
    const plain = rollSetup(character.document, sources, { selector: fortitude, chosen: new Set() });
    const grabbed = rollSetup(character.document, sources, {
      selector: fortitude,
      chosen: new Set(),
      context: { traits: [], options: ['inflicts:grabbed'] } as never,
    });
    expect(Number(grabbed?.statistic.total)).toBe(Number(plain?.statistic.total) + 1);
  });

  test('switching back to Mirror Skin trains Deception again', async () => {
    await playEdit({ field: 'setToggle', toggle: SLIME_MODE, state: { on: true, suboption: 'mirror' } } as PlayCommand);

    expect(deceptionRank()).toBe('trained');
  });

  test('the mode is offered as a toggle with both choices', () => {
    const slots = slotContent(registry);
    const toggles = equippedRules(character.document, itemContent(registry), slots).toggles;

    const shownToggles = toggles.map(({ key, option, suboptions, suboption }) => [
      String(key),
      String(option),
      suboptions?.map(String),
      suboption === undefined ? undefined : String(suboption),
    ]);

    expect(shownToggles).toEqual([
      [SLIME_MODE, 'option:gloam-mode', ['mirror', 'sticky'], 'mirror'],
    ]);
  });

  test('uninvesting removes everything: weakness, Deception, the lines and the toggle', async () => {
    const line = character.document.inventory.items.find(({ item }) => item === SLIME);
    await patch({ field: 'investItem', id: line?.id ?? '', invested: false } as CharacterPatch);
    const statistics = sheet();

    expect(characterDefences(character.document, sourcesOf(character.document)).weaknesses).toEqual([]);
    expect(deceptionRank()).toBeUndefined();
    expect(homebrewLines(statistics, 'save:will')).toEqual([]);
    expect(equippedRules(character.document, itemContent(registry), slotContent(registry)).toggles).toEqual([]);
  });
});

describe('HB-4: a homebrew deity whose blessing gives +1 to downtime checks', () => {
  const BLESSING = 'Blessing of the Quiet Harvest (downtime)';

  test('the homebrew deity fills the deity slot, and the blessing is a boon', async () => {
    await patch({ field: 'selectSlot', slot: DEITY_SLOT, selection: homebrew('deity:the-quiet-harvest') });
    await patch({ field: 'addBoon', boon: homebrew('effect:blessing-of-the-quiet-harvest') });

    expect(character.document.build.choices[DEITY_SLOT]).toBe(homebrew('deity:the-quiet-harvest'));
    expect(character.document.build.boons).toContain(homebrew('effect:blessing-of-the-quiet-harvest'));
  });

  test('every skill and Perception shows a conditional +1 status line; no total includes it', () => {
    const statistics = sheet();

    for (const selector of ['skill:crafting', 'skill:athletics', 'perception']) {
      expect(homebrewLines(statistics, selector)).toEqual([`${BLESSING}: status 1 conditional`]);
      const total = value(statistics, selector);
      expect(total.total).toBe(total.computed);
    }
  });

  test('claimed for a downtime check, the bonus applies', () => {
    const sources = sourcesOf(character.document);
    const crafting = Selector.parse('skill:crafting');
    const offered = rollSetup(character.document, sources, { selector: crafting, chosen: new Set() });
    const chosen = new Set(offered?.conditional.map(({ modifier }) => modifier.id));
    const claimed = rollSetup(character.document, sources, { selector: crafting, chosen });

    expect(Number(claimed?.statistic.total)).toBe(Number(offered?.statistic.total) + 1);
  });

  test('the author chooses the bonus type in the source: circumstance or untyped instead of status', async () => {
    const base = await officialContent(['core-rules', 'player-core']);

    for (const type of ['circumstance', 'untyped']) {
      const edited: HomebrewSource = {
        ...source,
        files: source.files.map((file) =>
          file.name === 'effect.yaml'
            ? { ...file, content: JSON.parse(JSON.stringify(file.content).replace('"type":"status"', `"type":"${type}"`)) }
            : file,
        ),
      };
      const compiled = compileHomebrew(edited, base);

      expect(compiled.ok).toBe(true);
      const entries = compiled.ok ? compiled.pack.otherEntries : [];
      const effect = entries.find(({ slug }) => slug === 'effect:blessing-of-the-quiet-harvest');
      expect(effect?.rules[0]).toMatchObject({ key: 'FlatModifier', type });
    }
  });
});

describe('HB-5: a narrative blessing, "last words"', () => {
  test('is a feature with text and no mechanical effect', async () => {
    const lastWords = homebrew('effect:last-words');
    const before = sheet();
    await patch({ field: 'addBoon', boon: lastWords });
    const after = sheet();

    expect(character.document.build.boons).toContain(lastWords);

    const entry = registry.packs.flatMap(({ otherEntries }) => otherEntries).find(({ id: each }) => each === lastWords);
    expect(entry?.rules).toEqual([]);
    expect(JSON.stringify(entry?.description)).toContain('Should you die, you may speak a few last words');
    expect([...after].map(([selector, result]) => [selector, result.ok && result.total])).toEqual(
      [...before].map(([selector, result]) => [selector, result.ok && result.total]),
    );
  });
});
