import type { RuleJson } from '@pioneer/rules/sdk/testing';
import * as z from 'zod';

import { RuleElement } from '../rule-element';
import { ContentEntry } from '../typed-content-entry';

/** Parsed entries back as the JSON a pack stores, to define a pack from them. */
export function encodedEntries(entries: ReadonlyArray<ContentEntry>): ReadonlyArray<z.input<typeof ContentEntry>> {
  return entries.map((entry) => z.encode(ContentEntry, entry));
}

/** A parsed rule element back as the JSON a pack stores, to place it in play through a builder that parses. */
export function encodedRule(element: RuleElement): RuleJson {
  // oxlint-disable-next-line typescript/no-unsafe-assignment, unicorn/prefer-structured-clone -- the round trip drops the undefined the encoded type allows
  const json: RuleJson = JSON.parse(JSON.stringify(z.encode(RuleElement, element)));

  return json;
}
