import { RulesMessage } from '@pioneer/rules/core';
import type { MessageDescriptor } from '@pioneer/shared/kernel';
import type * as z from 'zod';

/**
 * English for the rule messages a homebrew author is likely to meet. The app formats every message key in the viewer's
 * locale; the compiler runs from the command line and in tests, so it words the common ones itself and names the key
 * with its parameters for the rest, never dropping one.
 */
const ENGLISH: Readonly<Record<string, (params: Readonly<Record<string, string | number>>) => string>> = {
  [RulesMessage.UnknownElement]: ({ key }) => `"${key}" is not a rule element the engine knows`,
  [RulesMessage.ListSpellsTarget]: () => 'ListSpells names an "entry" (a spellcasting entry slug) or a "tradition", one of the two',
  [RulesMessage.SuboptionsNeedToggle]: () => 'a RollOption with suboptions must be "toggleable: true"',
  [RulesMessage.RollOptionUnknownSuboption]: ({ option, toggle, suboptions }) =>
    `reads "${option}", but the toggle "${toggle}" offers only ${suboptions}: this would never apply`,
  [RulesMessage.ItemAlterationDieSize]: ({ value }) =>
    `a damage die of ${value} faces is no die size: use 4, 6, 8, 10 or 12 (d4 to d12)`,
  [RulesMessage.RollOptionNeverSet]: ({ option, namespace }) =>
    `reads "${option}", but nothing sets an option in "${namespace}", which this pack declares known: this would never apply`,
};

/** A message descriptor in English where the compiler knows it, else its key and parameters. */
export function describeMessage({ key, params = {} }: MessageDescriptor): string {
  const english = ENGLISH[key];

  if (english !== undefined) {
    return english(params);
  }

  const shown = Object.entries(params).map(([name, value]) => `${name}: ${String(value)}`);

  return shown.length === 0 ? key : `${key} (${shown.join(', ')})`;
}

/** One zod issue in English: the rule message it carries, else zod's own wording. */
export function describeIssue(issue: z.core.$ZodIssue): string {
  const carried: unknown = issue.code === 'custom' ? issue.params?.['message'] : undefined;

  if (typeof carried === 'object' && carried !== null && 'key' in carried && typeof carried.key === 'string') {
    return describeMessage(carried as MessageDescriptor);
  }

  return issue.message;
}
