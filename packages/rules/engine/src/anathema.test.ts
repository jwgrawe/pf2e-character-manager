import { describe, expect, test } from 'bun:test';

import { AnathemaTag, EntrySlug } from '@pioneer/rules/sdk';

import { brokenAnathema } from './anathema';

describe('brokenAnathema', () => {
  test.each([
    { action: 'action:lie', tags: [AnathemaTag.Lie], broken: [AnathemaTag.Lie] },
    { action: 'action:lie', tags: [AnathemaTag.CreateUndead], broken: [] },
    { action: 'action:lie', tags: [], broken: [] },
    { action: 'action:feint', tags: [AnathemaTag.Lie], broken: [] },
    { action: 'action:impersonate', tags: [AnathemaTag.Lie], broken: [] },
    { action: 'feat:instant-army', tags: [AnathemaTag.CreateUndead], broken: [AnathemaTag.CreateUndead] },
    { action: 'feat:instinctual-creation', tags: [AnathemaTag.CreateUndead], broken: [AnathemaTag.CreateUndead] },
    { action: 'feat:instant-army', tags: [AnathemaTag.Lie], broken: [] },
  ])('$action under $tags breaks $broken', ({ action, tags, broken }) => {
    expect(brokenAnathema(EntrySlug.parse(action), tags)).toStrictEqual(broken);
  });

  test('an action with no slug breaks nothing', () => {
    expect(brokenAnathema(undefined, [AnathemaTag.Lie])).toStrictEqual([]);
  });
});
