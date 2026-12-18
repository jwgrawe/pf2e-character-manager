import { describe, expect, test } from 'bun:test';

import { ContentId, SlotKey } from '@pioneer/rules/sdk';
import { newId } from '@pioneer/shared/kernel';

import { decodeCharacterDocument } from './character-document';
import { pickOverrideOf, PickOverridesSchema, withoutPickOverride, withPickOverride } from './pick-overrides';
import { PAST_DOCUMENTS } from './testing/past-documents';
import { CharacterSchemaVersion } from './character-document-upgrades';

const SLOT = SlotKey.parse('class-feat-2');

describe('pick overrides (ADR 0018)', () => {
  test('a version 33 document reads with no overrides', () => {
    const document = decodeCharacterDocument(PAST_DOCUMENTS.get(CharacterSchemaVersion.parse(33)));

    expect(document.build.pickOverrides).toStrictEqual({});
  });

  test('records the pick and a trimmed note; an empty note records none', () => {
    const document = decodeCharacterDocument(PAST_DOCUMENTS.get(CharacterSchemaVersion.parse(33)));
    const feat = ContentId.parse(newId());
    const noted = withPickOverride(document, { slot: SLOT, selection: feat, note: ' GM said yes ' });
    const bare = withPickOverride(noted, { slot: SLOT, selection: feat, note: '   ' });

    expect(noted.build.choices[SLOT]).toBe(feat);
    expect(pickOverrideOf(noted, SLOT)).toStrictEqual({ selection: feat, note: 'GM said yes' });
    expect(pickOverrideOf(bare, SLOT)).toStrictEqual({ selection: feat });
  });

  test('an override whose record names another pick than the slot holds is not one', () => {
    const document = decodeCharacterDocument(PAST_DOCUMENTS.get(CharacterSchemaVersion.parse(33)));
    const overridden = withPickOverride(document, { slot: SLOT, selection: ContentId.parse(newId()) });
    const replaced = { ...overridden, build: { ...overridden.build, choices: { ...overridden.build.choices, [SLOT]: ContentId.parse(newId()) } } };

    expect(pickOverrideOf(replaced, SLOT)).toBeUndefined();
    expect(withoutPickOverride(overridden, SLOT).build.pickOverrides).toStrictEqual({});
  });

  test('the schema refuses a note past its limit', () => {
    expect(PickOverridesSchema.safeParse({ [SLOT]: { selection: 'x', note: 'n'.repeat(501) } }).success).toBe(false);
  });
});
