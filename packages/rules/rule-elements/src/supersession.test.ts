import { describe, expect, test } from 'bun:test';

import { ContentId, contentId, EntrySlug, PackId, SourceKind } from '@pioneer/rules/core';
import { UserId } from '@pioneer/shared/kernel';

import { resolveSupersession } from './supersession';
import type { SupersedingEntry } from './supersession';

const AUTHOR = UserId.parse('00000000-0000-4000-8000-000000000001');

function idOf(pack: string, name: string): ContentId {
  return ContentId.parse(contentId(PackId.parse(pack), EntrySlug.parse(`feat:${name}`)));
}

const sword = idOf('player-core', 'sword');
const blade = idOf('house', 'blade');
const edge = idOf('table', 'edge');
const rival = idOf('rival', 'blade');

function homebrew(id: ContentId, supersedes: ReadonlyArray<ContentId>): SupersedingEntry {
  return {
    id,
    supersedes,
    sources: [{ kind: SourceKind.Homebrew, author: AUTHOR, pack: PackId.parse('house') }],
  };
}

describe('resolveSupersession', () => {
  test('a homebrew entry replaces the official one it names, and nothing else', () => {
    const result = resolveSupersession([homebrew(blade, [sword])]);

    expect(result.replacementFor(sword)).toBe(blade);
    expect(result.isReplaced(sword)).toBe(true);
    expect(result.isReplaced(blade)).toBe(false);
  });

  test('without the pack there is nothing to replace', () => {
    const result = resolveSupersession([]);

    expect(result.isReplaced(sword)).toBe(false);
    expect(result.conflicts).toStrictEqual([]);
  });

  test('a chain is followed to its last entry', () => {
    const result = resolveSupersession([homebrew(blade, [sword]), homebrew(edge, [blade])]);

    expect(result.replacementFor(sword)).toBe(edge);
    expect(result.replacementFor(blade)).toBe(edge);
  });

  test('two entries naming one are reported, and neither replaces it', () => {
    const result = resolveSupersession([homebrew(blade, [sword]), homebrew(rival, [sword])]);

    expect(result.conflicts).toStrictEqual([{ target: sword, replacers: [blade, rival] }]);
    expect(result.isReplaced(sword)).toBe(false);
  });

  test('a cycle is reported once and replaces nothing on it', () => {
    const result = resolveSupersession([homebrew(blade, [edge]), homebrew(edge, [blade])]);

    expect(result.cycles).toHaveLength(1);
    expect(result.isReplaced(blade)).toBe(false);
    expect(result.isReplaced(edge)).toBe(false);
  });

  test('a cycle is still reported when another entry also names one of its members', () => {
    const result = resolveSupersession([homebrew(blade, [edge]), homebrew(edge, [blade]), homebrew(rival, [blade])]);

    expect(result.cycles).toHaveLength(1);
    expect(result.conflicts).toStrictEqual([{ target: blade, replacers: [edge, rival] }]);
    expect(result.isReplaced(edge)).toBe(false);
  });

  test('a loop of three is one cycle, and a chain running into it replaces nothing', () => {
    const outside = idOf('far', 'start');

    const result = resolveSupersession([
      homebrew(blade, [edge, outside]),
      homebrew(edge, [rival]),
      homebrew(rival, [blade]),
    ]);

    expect(result.cycles).toHaveLength(1);
    expect(result.cycles[0]).toHaveLength(3);
    expect(result.isReplaced(outside)).toBe(false);
  });

  test('an entry with no homebrew source replaces nothing', () => {
    const official: SupersedingEntry = { id: blade, supersedes: [sword], sources: [] };

    expect(resolveSupersession([official]).isReplaced(sword)).toBe(false);
  });
});
