import { expect, test } from 'bun:test';

import { contentId, EntrySlug, PackId } from '@pioneer/rules/sdk';

import { MANUAL_ENTRY } from './manual-line';

test('the written-out entry id is the one the engine gives custom effects', () => {
  expect(MANUAL_ENTRY).toBe(String(contentId(PackId.parse('character'), EntrySlug.parse('effect:custom-effects'))));
});
