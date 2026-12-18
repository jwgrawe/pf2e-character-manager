import { describe, expect, test } from 'bun:test';

import { ContentRegistry } from '@pioneer/rules/rule-elements';
import { Level } from '@pioneer/rules/sdk';
import { CORE_NAMESPACES } from '@pioneer/rules/sdk/testing';

import { characterSlots } from './character-slot-status';
import { DocumentReads, DocumentReadsAt } from './document-reads';
import { preparedStatuses } from './prepared-slot-status';
import { preparedSlots } from './prepared-spells';
import { preparedReads, slotContent } from './slot-offer';
import { CharacterBuilder, playerCoreClasses, playerCoreClassId, spellFixtureId, spellFixtures } from './testing';

const registry = new ContentRegistry();

registry.register(playerCoreClasses());

registry.register(spellFixtures());

const content = { ...slotContent(registry), namespaces: CORE_NAMESPACES };
const other = { ...slotContent(registry), namespaces: CORE_NAMESPACES };

function wizard(level = 5): CharacterBuilder {
  return new CharacterBuilder().picking('class', playerCoreClassId('wizard')).picking('boost:1:class:0', 'int').atLevel(level);
}

describe('DocumentReads', () => {
  test('reads once per document and content, and again for another of either', () => {
    const reads = new DocumentReads<number>();
    const { document } = wizard().build();
    const { document: changed } = wizard(6).build();
    let count = 0;
    const read = (): number => {
      count += 1;

      return count;
    };

    expect(reads.of(document, content, read)).toBe(1);
    expect(reads.of(document, content, read)).toBe(1);
    expect(reads.of(changed, content, read)).toBe(2);
    expect(reads.of(document, other, read)).toBe(3);
    expect(count).toBe(3);
  });

  test('a read that gives undefined is kept too', () => {
    const reads = new DocumentReads<undefined>();
    const { document } = wizard().build();
    let count = 0;
    const read = (): undefined => {
      count += 1;
    };

    reads.of(document, content, read);
    reads.of(document, content, read);
    expect(count).toBe(1);
  });

  test('DocumentReadsAt reads once per level', () => {
    const reads = new DocumentReadsAt<string>();
    const { document } = wizard().build();
    const seen: Array<number> = [];
    const at = (level: number): string =>
      reads.of(document, content, Level.parse(level), () => {
        seen.push(level);

        return `read at ${level}`;
      });

    expect([at(3), at(4), at(3)]).toEqual(['read at 3', 'read at 4', 'read at 3']);
    expect(seen).toEqual([3, 4]);
  });
});

describe('reads shared per document', () => {
  test("the character's slots are read once for a document, and again after an edit", () => {
    const { document } = wizard().build();
    const first = characterSlots(document, content);

    expect(characterSlots(document, content)).toBe(first);

    const edited = { ...document, build: { ...document.build, choices: { ...document.build.choices, 'prepared:wizard:3:0': spellFixtureId('fireball') } } };
    const after = characterSlots(edited, content);

    expect(after).not.toBe(first);
    expect(after.find((slot) => slot.key === 'prepared:wizard:3:0')).toMatchObject({ status: 'filled', selectionName: 'Fireball' });
  });

  test('prepared statuses at a level are equal however often they are asked, and each caller gets its own list', () => {
    const { document } = wizard().build();
    const first = preparedStatuses(document, content, Level.parse(7));
    const again = preparedStatuses(document, content, Level.parse(7));

    expect(again).toEqual(first);
    expect(again).not.toBe(first);
    expect(preparedStatuses(document, content, Level.parse(3)).length).toBeLessThan(first.length);
  });

  test("a slot's options follow the access and spellbook the build has, though they are shared between documents", () => {
    const { document } = wizard().build();
    const names = (each: typeof document, key: string): Array<string> =>
      (preparedSlots(each, preparedReads(each, content)).find((slot) => slot.key === key)?.options ?? []).map((spell) => String(spell.name));

    expect(names(document, 'prepared:wizard:3:0')).toEqual(['Fireball', 'Force-barrage']);

    const access = { ...document, build: { ...document.build, spellAccess: [spellFixtureId('veil-of-privacy')] } };
    expect(names(access, 'prepared:wizard:3:0')).toContain('Veil-of-privacy');
    expect(names(document, 'prepared:wizard:3:0')).not.toContain('Veil-of-privacy');

    const book = { ...document, build: { ...document.build, spellbooks: { wizard: [spellFixtureId('fireball')] } } };
    expect(names(book, 'prepared:wizard:3:0')).toEqual(['Fireball']);
    expect(names(document, 'prepared:wizard:3:0')).toEqual(['Fireball', 'Force-barrage']);
  });
});
