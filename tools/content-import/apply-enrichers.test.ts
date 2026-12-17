import { describe, expect, test } from 'bun:test';

import { BacklogItem } from '@pioneer/interop/foundry';

import { enricherGapCount, replaceEnrichersInText, withEnricherGaps } from './apply-enrichers.ts';

interface TextJson {
  readonly type: string;
  readonly text: string;
}

interface ParagraphJson {
  readonly type: string;
  readonly content: ReadonlyArray<unknown>;
}

interface EntryJson {
  readonly id: string;
  readonly pack: string;
  readonly slug: string;
  readonly rules: ReadonlyArray<object>;
  readonly description: unknown;
}

interface GapJson {
  readonly type: string;
  readonly enricher: string;
}

const plain = (text: string): TextJson => ({ type: 'text', text });
const damage = { type: 'damage', instances: [{ formula: '2d6', damageType: 'fire' }] };
const paragraph = (...content: Array<unknown>): ParagraphJson => ({ type: 'paragraph', content });

const entry = (id: string, description: unknown): EntryJson => ({
  id,
  pack: 'p',
  slug: `slug-${id}`,
  rules: [],
  description,
});

const fileOf = (...entries: Array<unknown>): string => JSON.stringify(entries);

/** The description before the translators learned the damage roll, and after. */
const before = [paragraph(plain('Take '), plain(' damage.')), { type: 'rule' }];
const after = [paragraph(plain('Take '), damage, plain(' damage.')), { type: 'rule' }];

describe('replaceEnrichersInText', () => {
  test("puts the import's run in place and moves no other byte", () => {
    const source = `[\n  {"id": "a", "pack": "p", "slug": "slug-a", "rules": [ ], "description": ${JSON.stringify(before)}}\n]\n`;

    const merged = replaceEnrichersInText(source, new Map([['a', after]]));

    expect(JSON.parse(merged.text)).toEqual([entry('a', after)]);
    expect(merged.text.replace(JSON.stringify(after), JSON.stringify(before))).toBe(source);
    expect(merged.report).toEqual({ changed: ['p/slug-a'], handFixed: [] });
  });

  test('reads a link the old import left as its label as the same text', () => {
    const old = [paragraph(plain('You are Frightened 1.'))];
    const fresh = [paragraph(plain('You are '), { type: 'ref', id: 'x', label: 'Frightened 1' }, plain('.'))];

    const merged = replaceEnrichersInText(fileOf(entry('a', old)), new Map([['a', fresh]]));

    expect(JSON.parse(merged.text)).toEqual([entry('a', fresh)]);
  });

  test('skips a description fixed by hand, names it, and still takes the others', () => {
    const fixed = [paragraph(plain('Take '), plain(' damage, my way.'))];
    const source = fileOf(entry('a', fixed), entry('b', before));

    const merged = replaceEnrichersInText(
      source,
      new Map([
        ['a', after],
        ['b', after],
      ]),
    );

    expect(JSON.parse(merged.text)).toEqual([entry('a', fixed), entry('b', after)]);
    expect(merged.report).toEqual({ changed: ['p/slug-b'], handFixed: ['p/slug-a'] });
  });

  test('skips a description that holds an enricher the import does not', () => {
    const mine = [paragraph(plain('Take '), { type: 'action-cost', cost: 'one' }, plain(' damage.'))];
    const source = fileOf(entry('a', mine));

    const merged = replaceEnrichersInText(source, new Map([['a', after]]));

    expect(merged.text).toBe(source);
    expect(merged.report.handFixed).toEqual(['p/slug-a']);
  });

  test('leaves a description that differs only by check outcomes to --apply-outcomes', () => {
    const bare = [paragraph({ type: 'check', statistic: 'save:reflex', dc: 20 })];

    const outcomes = [
      paragraph({ type: 'check', statistic: 'save:reflex', dc: 20, outcomes: { success: [plain('Fine.')] } }),
    ];

    const source = fileOf(entry('a', bare));

    const merged = replaceEnrichersInText(source, new Map([['a', outcomes]]));

    expect(merged.text).toBe(source);
    expect(merged.report).toEqual({ changed: [], handFixed: [] });
  });

  test('replaces several runs in one file, whatever their order in the text', () => {
    const twoBefore = [paragraph(plain('Take '), plain(' damage.')), paragraph(plain('Then '), plain(' more.'))];

    const twoAfter = [
      paragraph(plain('Take '), damage, plain(' damage.')),
      paragraph(plain('Then '), damage, plain(' more.')),
    ];

    const source = fileOf(entry('a', twoBefore), entry('b', before));

    const merged = replaceEnrichersInText(
      source,
      new Map([
        ['a', twoAfter],
        ['b', after],
      ]),
    );

    expect(JSON.parse(merged.text)).toEqual([entry('a', twoAfter), entry('b', after)]);
    expect(merged.report.changed).toEqual(['p/slug-a', 'p/slug-b']);
  });

  test('a second run changes nothing', () => {
    const fresh = new Map([['a', after]]);
    const once = replaceEnrichersInText(fileOf(entry('a', before)), fresh);

    const twice = replaceEnrichersInText(once.text, fresh);

    expect(twice.text).toBe(once.text);
    expect(twice.report).toEqual({ changed: [], handFixed: [] });
  });
});

const enricher = (name: string): GapJson => ({ type: 'enricher', enricher: name });
const ruleGap = { type: 'rule', key: 'FlatModifier', raw: {} };

function item(slug: string, gaps: ReadonlyArray<object>): BacklogItem {
  return BacklogItem.parse({ type: 'entry', pack: 'p', slug: `feat:${slug}`, gaps });
}

function leftOutItem(slug: string, gaps: ReadonlyArray<object>): BacklogItem {
  return BacklogItem.parse({
    type: 'entry',
    pack: 'p',
    slug: `feat:${slug}`,
    gaps,
    leftOut: { reason: 'no-kind-data', detail: 'd' },
  });
}

const SETTLED = new Set(['p/feat:a', 'p/feat:c']);

describe('withEnricherGaps', () => {
  test("swaps an entry's enricher gaps for the import's, in place, and drops an emptied item", () => {
    const backlog = [
      item('a', [enricher('@Damage[x]'), ruleGap, enricher('[[/act]]')]),
      item('b', [enricher('@Check[y]')]),
      leftOutItem('c', [enricher('@UUID[z]')]),
    ];

    const fresh = [item('a', [enricher('[[/act]]'), ruleGap]), item('c', [])];

    expect(withEnricherGaps(backlog, fresh, SETTLED)).toEqual([
      item('a', [enricher('[[/act]]'), ruleGap]),
      item('b', [enricher('@Check[y]')]),
      leftOutItem('c', []),
    ]);
  });

  test("adds the import's enricher gaps after the others when the item held none", () => {
    const fresh = [item('a', [enricher('[[/act]]')])];

    expect(withEnricherGaps([item('a', [ruleGap])], fresh, SETTLED)).toEqual([
      item('a', [ruleGap, enricher('[[/act]]')]),
    ]);
  });

  test('keeps the gaps of an entry the import did not settle, a hand-fixed one included', () => {
    const backlog = [item('b', [enricher('@Check[y]')])];

    expect(withEnricherGaps(backlog, [], SETTLED)).toEqual(backlog);
  });

  test('a second run changes nothing', () => {
    const fresh = [item('a', [enricher('[[/act]]')])];
    const once = withEnricherGaps([item('a', [enricher('@Damage[x]'), enricher('[[/act]]')])], fresh, SETTLED);

    expect(withEnricherGaps(once, fresh, SETTLED)).toEqual(once);
    expect(enricherGapCount(once)).toBe(1);
  });
});
