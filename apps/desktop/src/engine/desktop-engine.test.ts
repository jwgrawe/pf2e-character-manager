import { describe, expect, test } from 'bun:test';

import { officialPacks } from '@pioneer/rules/catalog/official-packs';
import { ContentRegistry, contentPackFromContents } from '@pioneer/rules/rule-elements';
import { CharacterId } from '@pioneer/character/domain';
import { readPioneerCharacter } from '@pioneer/interop/pioneer';

import { splitCharacterFile } from './character-extras';
import { DEFAULT_BOOKS } from './content-index';
import { BundledContent } from './content-loader';
import { DesktopEngine, LOCAL_USER, referencedPacks, sheetView } from './desktop-engine';
import { nameIndex } from './sheet-view';
import { catalogFetcher } from './testing/catalog-fetcher';

const TIMEOUT = 60_000;

describe('DesktopEngine', () => {
  const engine = new DesktopEngine(catalogFetcher);

  test(
    'generates a character, saves it as a Pioneer file and reads it back to the same sheet',
    async () => {
      await engine.configure({ books: [...DEFAULT_BOOKS], homebrew: [] });
      const created = await engine.generate({ name: 'Test Bard', role: 'spellcaster', seed: 7 });

      expect(created.summary.name).toBe('Test Bard');
      expect(created.summary.level).toBe(1);
      expect(created.summary.className).toBeDefined();

      const file = JSON.parse(created.text) as { format: string };
      expect(file.format).toBe('pioneer-character');
      expect(referencedPacks(file).has('player-core')).toBe(true);

      const first = await engine.sheet(created.summary.id);
      expect(first.view.issues).toEqual([]);
      expect(first.view.ac.total).toBeGreaterThan(10);
      expect(first.view.hp.total).toBeGreaterThan(0);
      expect(first.view.spellcasting.length).toBeGreaterThan(0);
      expect(first.view.strikes.length).toBeGreaterThan(0);

      // Every derived number carries a breakdown that adds up to its total.
      for (const stat of [first.view.ac, first.view.perception, ...first.view.saves, ...first.view.skills]) {
        const applied = stat.lines.filter((line) => line.status === 'applied').reduce((sum, line) => sum + (line.value ?? 0), 0);
        const base = stat.base.reduce((sum, term) => sum + term.value, 0);

        if (stat.overrides.length === 0) {
          expect(base + applied).toBe(stat.total ?? Number.NaN);
        }
      }

      const reread = await engine.hydrate([{ fileName: 'test-bard.json', text: created.text }]);
      expect(reread.issues).toEqual([]);
      const [again] = reread.characters;
      expect(again?.summary.name).toBe('Test Bard');

      const second = await engine.sheet(again?.summary.id ?? '');
      expect({ ...second.view, id: '' }).toEqual({ ...first.view, id: '' });
    },
    TIMEOUT,
  );

  test('reports an unreadable file and still loads the others', async () => {
    const result = await engine.hydrate([{ fileName: 'broken.json', text: '{"format":"something-else"}' }]);

    expect(result.characters).toEqual([]);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]?.fileName).toBe('broken.json');
  });

  test('reports a homebrew pack that fails validation', async () => {
    const { issues } = await engine.configure({
      books: [...DEFAULT_BOOKS],
      homebrew: [{ kind: 'pack', fileName: 'bad.json', text: JSON.stringify({ pack: { id: 'x' }, entries: [{}] }) }],
    });

    expect(issues.map((issue) => issue.source)).toEqual(['homebrew/bad.json']);
  });

  test(
    'the trusted bundle path derives the same sheet as fully validated packs',
    async () => {
      await engine.configure({ books: [...DEFAULT_BOOKS], homebrew: [] });
      const created = await engine.generate({ seed: 1234, role: 'melee' });
      const read = readPioneerCharacter(splitCharacterFile(JSON.parse(created.text)).pioneer as never, {
        id: CharacterId.parse('00000000-0000-4000-8000-000000000001'),
        ownerId: LOCAL_USER,
      });

      if (!read.ok) {
        throw new Error(`unreadable: ${read.problem}`);
      }

      const validated = new ContentRegistry();

      for (const id of ['core-rules', ...DEFAULT_BOOKS]) {
        const loader = officialPacks.find((pack) => String(pack.id) === id);

        if (loader === undefined) {
          throw new Error(`no pack ${id}`);
        }

        validated.register(contentPackFromContents(await loader.load()));
      }

      const { registry: trusted } = await new BundledContent(catalogFetcher).registry(DEFAULT_BOOKS);
      const fromTrusted = sheetView(read.character, trusted, nameIndex(trusted), 'x');
      const fromValidated = sheetView(read.character, validated, nameIndex(validated), 'x');

      expect(fromTrusted.issues).toEqual([]);
      expect(fromTrusted).toEqual(fromValidated);
    },
    TIMEOUT,
  );
});
