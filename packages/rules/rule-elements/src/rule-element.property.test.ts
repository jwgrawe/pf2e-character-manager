import { describe, expect, test } from 'bun:test';

import { RulesMessage } from '@pioneer/rules/core';
import { fieldIssues, message } from '@pioneer/shared/kernel';
import { assert, jsonValue, property, string } from 'fast-check';
import * as z from 'zod';

import { RuleElement, RuleElements } from './rule-element';
import { RuleElementKey } from './rule-element-base';
import { ruleElementJson } from './testing';

const KNOWN_KEYS: ReadonlySet<string> = new Set(Object.values(RuleElementKey));

describe('rule elements (properties)', () => {
  test('valid elements encode back unchanged and read again to themselves', () => {
    assert(
      property(ruleElementJson, (json) => {
        const parsed = RuleElement.parse(json);
        const encoded: unknown = z.encode(RuleElement, parsed);
        expect(encoded).toStrictEqual(json);
        expect(RuleElement.parse(encoded)).toStrictEqual(parsed);
      }),
    );
  });

  test('an unknown key is rejected with a descriptor naming it', () => {
    assert(
      property(
        ruleElementJson,
        string().filter((key) => !KNOWN_KEYS.has(key)),
        (json, key) => {
          const result = RuleElement.safeParse({ ...json, key });
          expect(result.success ? [] : fieldIssues(result.error.issues)).toStrictEqual([
            { path: ['key'], message: message(RulesMessage.UnknownElement, { key }) },
          ]);
        },
      ),
    );
  });

  test('an extra field on any element is rejected', () => {
    assert(
      property(ruleElementJson, (json) => {
        expect(RuleElement.safeParse({ ...json, label: 'Extra' }).success).toBe(false);
      }),
    );
  });

  test('arbitrary JSON never throws', () => {
    assert(
      property(jsonValue(), (json) => {
        expect(() => RuleElement.safeParse(json)).not.toThrow();
        expect(() => RuleElements.safeParse(json)).not.toThrow();
      }),
    );
  });
});
