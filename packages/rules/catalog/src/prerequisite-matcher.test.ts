import { describe, expect, test } from 'bun:test';

import type { Predicate } from '@pioneer/rules/sdk';
import { ContentKey, ContentKind, ContentText, RichText, RollOption } from '@pioneer/rules/sdk';
import { predicateFrom } from '@pioneer/rules/sdk/testing';
import type * as z from 'zod';

import { prerequisiteMatches, readPrerequisites } from './prerequisite-matcher';
import type { NamedEntry, PrerequisiteNames } from './prerequisite-names';
import { entry } from './testing/prerequisite-entries';

const prose = (words: string): RichText =>
  RichText.parse([{ type: 'paragraph', content: [{ type: 'text', text: words }] }]);

const named = (kind: ContentKind, option: string): NamedEntry => ({ kind, option: RollOption.parse(option) });

const NAMES: PrerequisiteNames = {
  entries: new Map([
    [
      'shield block',
      [named(ContentKind.Feat, 'feat:shield-block'), named(ContentKind.AncestryFeature, 'feature:shield-block')],
    ],
    ['fighter dedication', [named(ContentKind.Feat, 'feat:fighter-dedication')]],
    ['rogue dedication', [named(ContentKind.Feat, 'feat:rogue-dedication')]],
    ['cat fall', [named(ContentKind.Feat, 'feat:cat-fall')]],
    ['leaf leshy', [named(ContentKind.Heritage, 'heritage:leaf-leshy')]],
    ['dwarf', [named(ContentKind.Ancestry, 'ancestry:dwarf')]],
    ['cleric', [named(ContentKind.Class, 'class:cleric')]],
    ['sarenrae', [named(ContentKind.Deity, 'deity:primary:sarenrae')]],
    ["warden's boon", [named(ContentKind.Feat, 'feat:wardens-boon')]],
    ['animal companion', [named(ContentKind.Feat, 'feat:animal-companion')]],
    ['warrior muse', [named(ContentKind.ClassFeature, 'feature:warrior')]],
    ['storm order', [named(ContentKind.ClassFeature, 'feature:storm-order')]],
  ]),
  variants: new Map([
    ['animal companion', [named(ContentKind.Feat, 'feat:animal-companion-ranger')]],
    [
      'incredible companion',
      [
        named(ContentKind.Feat, 'feat:incredible-companion-druid'),
        named(ContentKind.Feat, 'feat:incredible-companion-ranger'),
      ],
    ],
  ]),
  statistics: new Map([
    ['athletics', 'skill:athletics'],
    ['nature', 'skill:nature'],
    ['religion', 'skill:religion'],
    ['arcana', 'skill:arcana'],
    ['occultism', 'skill:occultism'],
    ['perception', 'perception'],
    ['cooking lore', 'skill:lore:cooking'],
  ]),
  features: new Map([
    ['spellstrike', [RollOption.parse('feature:spellstrike'), RollOption.parse('feat:spellstriker')]],
    ['ruffian', [RollOption.parse('feature:ruffian')]],
    ['ruffian racket', [RollOption.parse('feature:ruffian')]],
    ['thief racket', [RollOption.parse('feature:thief')]],
    ['armor innovation', [RollOption.parse('feature:armor-innovation')]],
    ['weapon innovation', [RollOption.parse('feature:weapon-innovation')]],
  ]),
};

const read = (words: string): Predicate | undefined => readPrerequisites(prose(words), NAMES).predicate;
const predicate = (statements: z.core.util.JSONType): Predicate => predicateFrom(statements);

describe('prerequisite matcher', () => {
  test.each([
    ['a familiar', ['self:companion:familiar']],
    ['A Familiar', ['self:companion:familiar']],
    ['an animal companion', ['self:companion:animal-companion']],
    ['An Animal Companion', ['self:companion:animal-companion']],
    [
      'trained in Athletics; an animal companion',
      [{ gte: ['skill:athletics:rank', 1] }, 'self:companion:animal-companion'],
    ],
    ['trained in Athletics; a familiar', [{ gte: ['skill:athletics:rank', 1] }, 'self:companion:familiar']],
  ])('reads a companion the character has: "%s"', (words, expected) => {
    expect(read(words)).toStrictEqual(predicate(expected));
  });

  test.each([
    ['trained in Athletics', [{ gte: ['skill:athletics:rank', 1] }]],
    ['expert in Perception', [{ gte: ['perception:rank', 2] }]],
    ['master in Cooking Lore', [{ gte: ['skill:lore:cooking:rank', 3] }]],
    [
      'legendary in Arcana, Nature, Occultism, or Religion',
      [
        {
          or: [
            { gte: ['skill:arcana:rank', 4] },
            { gte: ['skill:nature:rank', 4] },
            { gte: ['skill:occultism:rank', 4] },
            { gte: ['skill:religion:rank', 4] },
          ],
        },
      ],
    ],
    ['trained in Nature and Religion', [{ gte: ['skill:nature:rank', 1] }, { gte: ['skill:religion:rank', 1] }]],
    [
      'trained in at least one skill',
      [
        {
          or: [
            { gte: ['skill:athletics:rank', 1] },
            { gte: ['skill:nature:rank', 1] },
            { gte: ['skill:religion:rank', 1] },
            { gte: ['skill:arcana:rank', 1] },
            { gte: ['skill:occultism:rank', 1] },
          ],
        },
      ],
    ],
  ])('reads a skill rank: "%s"', (words, expected) => {
    expect(read(words)).toStrictEqual(predicate(expected));
  });

  test.each([
    ['Strength +2', [{ gte: ['attribute:str:mod', 2] }]],
    ['Charisma +3', [{ gte: ['attribute:cha:mod', 3] }]],
    ['8th level', [{ gte: ['self:level', 8] }]],
    ['level 2', [{ gte: ['self:level', 2] }]],
  ])('reads an attribute minimum as Foundry writes it, or a level: "%s"', (words, expected) => {
    expect(read(words)).toStrictEqual(predicate(expected));
  });

  test.each([
    ['holy', ['self:trait:holy']],
    ['unholy trait', ['self:trait:unholy']],
    ['holy or unholy trait', [{ or: ['self:trait:holy', 'self:trait:unholy'] }]],
  ])('reads a sanctification trait: "%s"', (words, expected) => {
    expect(read(words)).toStrictEqual(predicate(expected));
  });

  test.each([
    ['Fighter Dedication', ['feat:fighter-dedication']],
    ['Dwarf', ['ancestry:dwarf']],
    ['Cleric', ['class:cleric']],
    ['Sarenrae', ['deity:primary:sarenrae']],
    ['leaf leshy heritage or Cat Fall skill feat', [{ or: ['heritage:leaf-leshy', 'feat:cat-fall'] }]],
    ['Dwarf ancestry', ['ancestry:dwarf']],
    ['Cleric class', ['class:cleric']],
    ['Sarenrae deity', ['deity:primary:sarenrae']],
    ['Fighter Dedication feat', ['feat:fighter-dedication']],
    ['Fighter Dedication class feat', ['feat:fighter-dedication']],
    ['Cat Fall ancestry feat', ['feat:cat-fall']],
    ['Fighter Dedication or Rogue Dedication', [{ or: ['feat:fighter-dedication', 'feat:rogue-dedication'] }]],
    ['warrior muse', ['feature:warrior']],
    ['Storm Order', ['feature:storm-order']],
  ])('reads a name as the option its entry sets: "%s"', (words, expected) => {
    expect(read(words)).toStrictEqual(predicate(expected));
  });

  test.each([
    ['Dexterity 14', [{ gte: ['attribute:dex:mod', 2] }]],
    ['Strength 16', [{ gte: ['attribute:str:mod', 3] }]],
  ])('reads a legacy attribute score as the modifier it gives: "%s"', (words, expected) => {
    expect(read(words)).toStrictEqual(predicate(expected));
  });

  test.each([
    ['Strength or Dexterity +2', [{ or: [{ gte: ['attribute:str:mod', 2] }, { gte: ['attribute:dex:mod', 2] }] }]],
    ['Strength, Dexterity, or Constitution +3', [{ or: [{ gte: ['attribute:str:mod', 3] }, { gte: ['attribute:dex:mod', 3] }, { gte: ['attribute:con:mod', 3] }] }]],
  ])('reads attributes that share one modifier as an or: "%s"', (words, expected) => {
    expect(read(words)).toStrictEqual(predicate(expected));
  });

  test('does not read a non-attribute before a shared modifier', () => {
    expect(read('Strength or Luck +2')).toBeUndefined();
  });

  test.each([
    ['Spellstrike', [{ or: ['feature:spellstrike', 'feat:spellstriker'] }]],
    ['ruffian racket', ['feature:ruffian']],
    ['Ruffian Racket or Thief Racket', [{ or: ['feature:ruffian', 'feature:thief'] }]],
    ['armor or weapon innovation', [{ or: ['feature:armor-innovation', 'feature:weapon-innovation'] }]],
    ['Fighter or Rogue Dedication', [{ or: ['feat:fighter-dedication', 'feat:rogue-dedication'] }]],
  ])('reads a class feature or an action by what gives it, and a kind said once for a list: "%s"', (words, expected) => {
    expect(read(words)).toStrictEqual(predicate(expected));
  });

  test.each([
    ['you aren\'t holy', [{ not: 'self:trait:holy' }]],
    ['you are not unholy', [{ not: 'self:trait:unholy' }]],
    ['you do not have the holy trait', [{ not: 'self:trait:holy' }]],
    ['you are unholy', ['self:trait:unholy']],
    ['you are not sanctified with the holy or unholy trait', [{ not: 'self:trait:holy' }, { not: 'self:trait:unholy' }]],
  ])('reads the character\'s own sanctification: "%s"', (words, expected) => {
    expect(read(words)).toStrictEqual(predicate(expected));
  });

  const anyDeity = {
    or: [
      'deity:primary:sanctification:none',
      'deity:primary:sanctification:can:holy',
      'deity:primary:sanctification:can:unholy',
      'deity:primary:sanctification:must:holy',
      'deity:primary:sanctification:must:unholy',
    ],
  };

  test.each([
    ['follower of a specific religion', [anyDeity]],
    ['worshipper of a specific deity', [anyDeity]],
    ['follower of a specific religion or philosophy', [anyDeity]],
    ['worshipper of Sarenrae', ['deity:primary:sarenrae']],
    ['worships Sarenrae', ['deity:primary:sarenrae']],
    ['healing font', ['divine-font:heal']],
    ['harmful font or healing font', [{ or: ['divine-font:harm', 'divine-font:heal'] }]],
  ])('reads a deity or a divine font: "%s"', (words, expected) => {
    expect(read(words)).toStrictEqual(predicate(expected));
  });

  test('a deity is read only as a deity', () => {
    expect(read('worshipper of Fighter Dedication')).toBeUndefined();
  });

  test('a name several entries share is met by any of them', () => {
    expect(read('Shield Block')).toStrictEqual(predicate([{ or: ['feat:shield-block', 'feature:shield-block'] }]));
  });

  test('a name without its class in brackets is met by any of its variants', () => {
    expect(read('Incredible Companion')).toStrictEqual(
      predicate([{ or: ['feat:incredible-companion-druid', 'feat:incredible-companion-ranger'] }]),
    );
  });

  test('a name is met by the entry with it and by its variants', () => {
    expect(read('Animal Companion')).toStrictEqual(
      predicate([{ or: ['feat:animal-companion', 'feat:animal-companion-ranger'] }]),
    );
  });

  test('a kind word only narrows to that kind', () => {
    expect(read('Cleric heritage')).toBeUndefined();
  });

  test('every clause must hold', () => {
    expect(read('Fighter Dedication; trained in Athletics; Strength +2')).toStrictEqual(
      predicate(['feat:fighter-dedication', { gte: ['skill:athletics:rank', 1] }, { gte: ['attribute:str:mod', 2] }]),
    );
  });

  test('ignores case, spacing, curly apostrophes and the full stop', () => {
    expect(read('  TRAINED in\nathletics. ')).toStrictEqual(predicate([{ gte: ['skill:athletics:rank', 1] }]));
    expect(read('Warden’s Boon')).toStrictEqual(predicate(['feat:wardens-boon']));
  });

  test('a trailing separator ends the list without a clause', () => {
    expect(read('Fighter Dedication;')).toStrictEqual(predicate(['feat:fighter-dedication']));
  });

  test.each([' ', ';', '.', ' ; . '])('gives no predicate for text with no clause: "%s"', (words) => {
    expect(readPrerequisites(prose(words), NAMES)).toStrictEqual({ predicate: undefined, unparsed: [], clauses: [] });
  });

  test.each([
    ['an unknown name', 'Swashbuckler Dedication'],
    ['a class feature no dedication offers', 'reactive strike'],
    ['an unknown skill', 'trained in Lore'],
    ['a rank in anything but a statistic', 'expert in Reflex saves'],
    ['a list that mixes "and" and "or"', 'trained in Athletics and Nature or Religion'],
    ['a list that says neither', 'Fighter Dedication, Rogue Dedication'],
    ['free text', 'a construct companion'],
    ['an attribute that is no attribute', 'Luck +2'],
  ])('leaves %s unparsed', (_name, words) => {
    expect(readPrerequisites(prose(words), NAMES)).toStrictEqual({
      predicate: undefined,
      unparsed: [words.toLowerCase()],
      clauses: [{ text: ContentText.parse(words), predicate: undefined }],
    });
  });

  test('gives no predicate when any clause is unparsed, and names the clauses that are', () => {
    expect(readPrerequisites(prose('Fighter Dedication;  a construct companion '), NAMES)).toStrictEqual({
      predicate: undefined,
      unparsed: ['a construct companion'],
      clauses: [
        { text: ContentText.parse('Fighter Dedication'), predicate: predicate(['feat:fighter-dedication']) },
        { text: ContentText.parse('a construct companion'), predicate: undefined },
      ],
    });
  });

  test('leaves prerequisites richer than one paragraph of text unread', () => {
    const twoParagraphs = RichText.parse([
      { type: 'paragraph', content: [{ type: 'text', text: 'Fighter Dedication' }] },
      { type: 'paragraph', content: [{ type: 'text', text: 'Strength +2' }] },
    ]);

    expect(readPrerequisites(twoParagraphs, NAMES)).toStrictEqual({ predicate: undefined, unparsed: [], clauses: [] });
  });
});

describe('prerequisite matches', () => {
  test('read each feat with prerequisites and no predicate', () => {
    const entries = [
      entry('Shield Block', 'feat', { category: 'general' }),
      entry('Shield Warden', 'feat', { category: 'class', prerequisites: prose('Shield Block') }),
      entry('Corrected', 'feat', {
        category: 'class',
        prerequisites: prose('Shield Block'),
        prerequisitePredicate: { nodes: ['feat:other'], roots: [0] },
      }),
      entry('Unparsed', 'feat', { category: 'class', prerequisites: prose('a construct companion') }),
    ];

    expect(prerequisiteMatches(entries)).toStrictEqual([
      {
        entry: ContentKey.parse('player-core/feat:shield-warden'),
        prerequisitePredicate: predicate(['feat:shield-block']),
        prerequisiteClauses: undefined,
      },
    ]);
  });

  test('read the clauses of a feat with several, and keep a predicate it already has', () => {
    const entries = [
      entry('Shield Block', 'feat', { category: 'general' }),
      entry('Corrected', 'feat', {
        category: 'class',
        prerequisites: prose('Shield Block; a construct companion'),
        prerequisitePredicate: { nodes: ['feat:other'], roots: [0] },
      }),
    ];

    expect(prerequisiteMatches(entries)).toStrictEqual([
      {
        entry: ContentKey.parse('player-core/feat:corrected'),
        prerequisitePredicate: undefined,
        prerequisiteClauses: [
          { text: ContentText.parse('Shield Block'), predicate: predicate(['feat:shield-block']) },
          { text: ContentText.parse('a construct companion'), predicate: undefined },
        ],
      },
    ]);
  });
});
