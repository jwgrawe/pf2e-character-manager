import { beforeAll, describe, expect, test } from 'bun:test';

import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import { ContentId, contentId, EntrySlug, PackId } from '@pioneer/rules/sdk';
import type { JsonValue } from '@pioneer/rules/core';

import { compileHomebrew, formatProblem, slugOfName } from './compile-homebrew';
import type { CompiledHomebrew, HomebrewProblem, HomebrewSource } from './compile-homebrew';
import { officialContent, parseSourceFile } from './node';
import { richTextOf } from './rich-text-source';
import { expandRule } from './rule-sugar';

let base: ContentRegistry;

beforeAll(async () => {
  base = await officialContent(['core-rules', 'player-core']);
}, 60_000);

const MANIFEST = { name: 'pack.yaml', content: { id: 'test-brew', title: 'Test Brew' } };

/** A source of one file of entries, `<kind>.yaml`. */
function sourceOf(
  file: string,
  entries: ReadonlyArray<JsonValue>,
  manifest: JsonValue = MANIFEST.content,
): HomebrewSource {
  return { manifest: { name: 'pack.yaml', content: manifest }, files: [{ name: file, content: [...entries] }] };
}

function compiled(source: HomebrewSource): CompiledHomebrew {
  const result = compileHomebrew(source, base);

  if (!result.ok) {
    throw new Error(result.problems.map(formatProblem).join('\n'));
  }

  return result;
}

function problems(source: HomebrewSource): ReadonlyArray<HomebrewProblem> {
  const result = compileHomebrew(source, base);

  return result.ok ? [] : result.problems;
}

function messages(source: HomebrewSource): ReadonlyArray<string> {
  return problems(source).map(formatProblem);
}

const FEAT = { name: 'Brave Little Toaster', level: 1, traits: ['general'], data: { category: 'general' } };

describe('compileHomebrew: what it fills in', () => {
  test("ids, slugs and sources come from the pack and the entry's name; defaults are filled", () => {
    const { pack, files } = compiled(sourceOf('feat.yaml', [FEAT]));
    const [feat] = pack.otherEntries;

    expect(String(feat?.slug)).toBe('feat:brave-little-toaster');
    const expected = contentId(PackId.parse('test-brew'), EntrySlug.parse('feat:brave-little-toaster'));

    expect(String(feat?.id)).toBe(String(expected));
    expect(feat).toMatchObject({ rarity: 'common', rules: [], sources: [{ kind: 'homebrew' }] });
    expect(Object.keys(files).sort()).toEqual(['feat.json', 'pack.json']);
    expect(files['pack.json']).toMatchObject({ id: 'test-brew', publisher: 'Homebrew', license: 'homebrew' });
  });

  test('a slug is the name, lower case, accents dropped and words hyphenated', () => {
    expect(slugOfName("Gloam (Pet Slime)")).toBe('gloam-pet-slime');
    expect(slugOfName('Élan of the Ŵild, Part 2!')).toBe('elan-of-the-wild-part-2');
  });

  test('the kind comes from the file name, singular or plural, or from the entry', () => {
    const plural = compiled(sourceOf('feats.yaml', [FEAT]));
    const named = compiled(sourceOf('misc.yaml', [{ ...FEAT, kind: 'feat' }]));

    expect(String(plural.pack.otherEntries[0]?.slug)).toBe('feat:brave-little-toaster');
    expect(String(named.pack.otherEntries[0]?.slug)).toBe('feat:brave-little-toaster');
  });

  test('@ref names an entry of another pack, or of this one by kind and slug', () => {
    const data = { category: 'other', duration: { type: 'unlimited' } };
    const effect = { name: 'Toasty', level: 1, rules: [], data };
    const feat = { ...FEAT, rules: [{ key: 'GrantItem', item: '@ref effect:toasty' }] };
    const source: HomebrewSource = {
      manifest: MANIFEST,
      files: [
        { name: 'feat.yaml', content: [feat] },
        { name: 'effect.yaml', content: [effect] },
      ],
    };
    const { pack } = compiled(source);
    const rule = pack.otherEntries.find(({ slug }) => slug === 'feat:brave-little-toaster')?.rules[0];

    expect(rule).toMatchObject({ item: contentId(PackId.parse('test-brew'), EntrySlug.parse('effect:toasty')) });
  });

  test('a clone copies an official entry, and set edits paths of the copy', () => {
    const spell = {
      name: 'Breathe Acid',
      clone: 'player-core/spell:breathe-fire',
      traits: ['acid', 'concentrate', 'manipulate'],
      set: { 'data.damage.0.damageType': 'acid' },
    };
    const { pack } = compiled(sourceOf('spell.yaml', [spell]));
    const [copy] = pack.otherEntries;
    const breatheFire = ContentId.parse(contentId(PackId.parse('player-core'), EntrySlug.parse('spell:breathe-fire')));

    expect(copy).toMatchObject({ level: 1, data: { damage: [{ damageType: 'acid', formula: '2d6' }] } });
    expect(copy?.id).not.toBe(breatheFire);
    expect(String(copy?.slug)).toBe('spell:breathe-acid');
  });

  test('shorthand rules expand to rule elements, with `when` as their predicate', () => {
    const feat = {
      ...FEAT,
      rules: [
        { bonus: 2, type: 'circumstance', to: 'skill:athletics', when: ['action:grapple'] },
        { proficiency: 'skill:crafting', rank: 'expert' },
        { mode: 'stance', choices: { high: 'High Guard', low: 'Low Guard' } },
      ],
    };
    const [entry] = compiled(sourceOf('feat.yaml', [feat])).pack.otherEntries;

    expect(entry?.rules).toMatchObject([
      {
        key: 'FlatModifier',
        selectors: ['skill:athletics'],
        type: 'circumstance',
        value: 2,
        predicate: ['action:grapple'],
      },
      { key: 'Proficiency', selector: 'skill:crafting', rank: 'expert' },
      {
        key: 'RollOption',
        option: 'option:stance',
        toggleable: true,
        suboptions: [
          { value: 'high', label: 'High Guard' },
          { value: 'low', label: 'Low Guard' },
        ],
      },
    ]);
  });
});

describe('compileHomebrew: what it refuses, and says why', () => {
  test('an @ref to nothing', () => {
    const feat = { ...FEAT, rules: [{ key: 'GrantItem', item: '@ref player-core/feat:no-such-feat' }] };

    expect(messages(sourceOf('feat.yaml', [feat]))).toEqual([
      'feat.yaml › Brave Little Toaster › rules.0.item: "player-core/feat:no-such-feat" names no entry ' +
        '(write <pack>/<kind>:<slug>, and load that pack)',
    ]);
  });

  test('a file whose name is no kind, with an entry naming none', () => {
    const [problem] = problems(sourceOf('stuff.yaml', [FEAT]));

    expect(problem).toMatchObject({ file: 'stuff.yaml', entry: 'Brave Little Toaster' });
    expect(problem?.message).toContain('kind');
  });

  test('a bonus with no type, and a shorthand with a field it does not take', () => {
    const feat = { ...FEAT, rules: [{ bonus: 1, to: 'perception' }, { proficiency: 'skill:arcana', rnak: 'expert' }] };
    const found = problems(sourceOf('feat.yaml', [feat]));

    expect(found.map(({ path }) => path).sort()).toEqual(['rules.0.type', 'rules.1.rnak']);
  });

  test('a predicate reading a suboption its mode does not offer', () => {
    const feat = {
      ...FEAT,
      rules: [
        { mode: 'stance', choices: ['high', 'low'] },
        { bonus: 1, type: 'status', to: 'ac', when: ['option:stance:hgih'] },
      ],
    };
    const [problem] = problems(sourceOf('feat.yaml', [feat]));

    expect(problem?.message).toContain('option:stance:hgih');
    expect(problem?.path).toStartWith('rules.1.predicate');
  });

  test('a set path the copy does not have', () => {
    const spell = { name: 'Breathe Acid', clone: 'player-core/spell:breathe-fire', set: { 'data.aera.size': 30 } };

    expect(messages(sourceOf('spell.yaml', [spell]))).toEqual([
      'spell.yaml › Breathe Acid › set.data.aera.size: "data.aera.size" leads nowhere: ' +
        'the copy has no "aera" there',
    ]);
  });

  test('ListSpells on an item, which the engine would never read', () => {
    const item = {
      name: 'Book of Frost',
      level: 1,
      data: { bulk: 'light', usage: { type: 'held', hands: 'one' } },
      rules: [{ key: 'ListSpells', entry: 'wizard', spells: ['@ref player-core/spell:breathe-fire'] }],
    };
    const [problem] = problems(sourceOf('equipment.yaml', [item]));

    expect(problem).toMatchObject({ entry: 'Book of Frost', path: 'rules.0' });
    expect(problem?.message).toContain('ListSpells is read from the build');
  });

  test('two entries with one slug', () => {
    const found = problems(sourceOf('feat.yaml', [FEAT, { ...FEAT, level: 2 }]));

    expect(found).toHaveLength(1);
    expect(found[0]?.message).toContain('feat:brave-little-toaster');
  });

  test('a manifest field it does not know', () => {
    const [problem] = problems(sourceOf('feat.yaml', [FEAT], { id: 'test-brew', title: 'T', licence: 'OGL' }));

    expect(problem).toMatchObject({ file: 'pack.yaml', path: '' });
    expect(problem?.message).toContain('licence');
  });

  test('a pack id that is no slug', () => {
    expect(messages(sourceOf('feat.yaml', [FEAT], { id: 'Test Brew', title: 'T' }))).toEqual([
      'pack.yaml › id: "Test Brew" is not a pack id: lowercase words joined by hyphens',
    ]);
  });

  test('an entry the content schema refuses is reported at its path', () => {
    const found = problems(sourceOf('feat.yaml', [{ ...FEAT, level: 'one' }]));

    expect(found.map(({ path }) => path)).toContain('level');
  });
});

describe('richTextOf', () => {
  const resolve = (reference: string): string | undefined =>
    reference === 'spell:fireball' ? '00000000-0000-5000-8000-000000000001' : undefined;

  test('paragraphs, headings, lists, emphasis, references and action glyphs', () => {
    const source = [
      '## Effect',
      '',
      'You **burn** *brightly*. Cast [[spell:fireball|a fireball]] as [two-actions].',
      '',
      '- one',
      '- two',
    ].join('\n');
    const { richText, unresolved } = richTextOf(source, resolve);
    const text = JSON.stringify(richText);

    expect(unresolved).toEqual([]);
    expect(text).toContain('"heading"');
    expect(text).toContain('"strong"');
    expect(text).toContain('00000000-0000-5000-8000-000000000001');
    expect(text).toContain('a fireball');
    expect(text).toContain('"two"');
    expect(text).toMatch(/bullet|list/u);
  });

  test('a reference to nothing is returned, not dropped', () => {
    expect(richTextOf('See [[spell:fireblal]].', resolve).unresolved).toEqual(['spell:fireblal']);
  });
});

describe('expandRule', () => {
  test('a rule with a key passes through, with when renamed to a flattened predicate', () => {
    const { element, problems: found } = expandRule({ key: 'Resistance', type: 'fire', value: 2, when: ['self:x'] });

    expect(found).toEqual([]);
    expect(element).toMatchObject({ key: 'Resistance', predicate: { nodes: ['self:x'], roots: [0] } });
    expect(element).not.toHaveProperty('when');
  });
});

describe('parseSourceFile', () => {
  test('reads YAML and JSON', () => {
    expect(parseSourceFile('feat.yaml', '- name: A\n  level: 1\n')).toEqual([{ name: 'A', level: 1 }]);
    expect(parseSourceFile('feat.json', '[{"name":"A"}]')).toEqual([{ name: 'A' }]);
  });
});
