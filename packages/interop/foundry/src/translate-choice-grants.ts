/**
 * A `ChoiceSet` whose choices carry objects, one field of which is the entry a `GrantItem` of the same item grants (a
 * background's skill and the feat that goes with it: `{ skill: 'athletics', feat: 'Compendium...Titan Wrestler' }`).
 * Pioneer's pick is one slug, so the pick keeps the field the other rules read (the skill), the `ChoiceSet` sets it as
 * a roll option, and the grant is made once for each choice, switched on by that roll option. A rule that reads the
 * kept field reads the pick itself. Any other rule is as it was.
 */

import { kebab } from './foundry-flags';
import { isFields, readOf, reads, slugOfChoice, substituted } from './translate-choice-reads';
import type { Fields } from './translate-choice-reads';

/** The field of the pick of `flag` that `raw` grants, when `raw` is a `GrantItem` whose uuid is nothing more than that read. */
function grantedField(raw: unknown, flag: string): string | undefined {
  if (!isFields(raw) || raw['key'] !== 'GrantItem' || typeof raw['uuid'] !== 'string') {
    return undefined;
  }

  const field = readOf(raw['uuid'], flag);

  return field === undefined || field.includes('.') ? undefined : field;
}

/** A `ChoiceSet`'s flag and its object-valued choices. */
interface ObjectChoices {
  readonly flag: string;
  readonly choices: ReadonlyArray<Fields>;
}

/** The object-valued choices of the `ChoiceSet` `raw`, by its flag; undefined for any other rule or a mixed list. */
function objectChoices(raw: unknown): ObjectChoices | undefined {
  if (
    !isFields(raw) ||
    raw['key'] !== 'ChoiceSet' ||
    typeof raw['flag'] !== 'string' ||
    !Array.isArray(raw['choices'])
  ) {
    return undefined;
  }

  const listed: ReadonlyArray<unknown> = raw['choices'];
  const choices = listed.filter((choice): choice is Fields => isFields(choice) && isFields(choice['value']));

  return choices.length > 0 && choices.length === listed.length ? { flag: raw['flag'], choices } : undefined;
}

/** The fields of the pick of `flag` that `node` reads, as the path after the flag. */
function fieldsRead(node: unknown, flag: string): ReadonlyArray<string> {
  const found = new Set<string>();
  const [, ...afterReads] = JSON.stringify(node).split(`rulesSelections.${flag}.`);

  for (const text of afterReads) {
    const path = /^[\w.]+/u.exec(text)?.[0];

    if (path !== undefined) {
      found.add(path);
    }
  }

  return [...found];
}

/** `node` with each read of the `field` of the pick of `flag` made a read of the pick. */
function readingThePick(node: unknown, flag: string, field: string): unknown {
  if (typeof node === 'string') {
    const read = `rulesSelections.${flag}.${field}`;
    const [head, ...tails] = node.split(read);

    // A read of a longer path (`skill.feat` for `skill`) is not this field's.
    let text = head ?? '';

    for (const tail of tails) {
      text += /^[\w.]/u.test(tail) ? `${read}${tail}` : `rulesSelections.${flag}${tail}`;
    }

    return text;
  }

  if (Array.isArray(node)) {
    return node.map((each: unknown) => readingThePick(each, flag, field));
  }

  return isFields(node)
    ? Object.fromEntries(Object.entries(node).map(([key, each]) => [key, readingThePick(each, flag, field)]))
    : node;
}

/** The pick of `flag` made plain on `field`, with the grants that read `granting` made for each choice. */
function fitted(raws: ReadonlyArray<unknown>, pick: GrantPick): ReadonlyArray<unknown> {
  return raws.flatMap((raw): ReadonlyArray<unknown> => {
    if (isFields(raw) && objectChoices(raw)?.flag === pick.flag) {
      const choices = pick.choices.map((choice) => ({ ...choice, value: slugOfChoice(choice, pick.field) }));

      return [{ ...raw, choices, rollOption: pick.namespace }];
    }

    if (grantedField(raw, pick.flag) === pick.granting && isFields(raw)) {
      return pick.choices.flatMap((choice) => {
        const filled = substituted(raw, pick.flag, choice['value']);
        const slug = slugOfChoice(choice, pick.field);
        const existing: ReadonlyArray<unknown> = Array.isArray(raw['predicate']) ? raw['predicate'] : [];

        return isFields(filled) && slug !== undefined
          ? [{ ...filled, predicate: [...existing, `${pick.namespace}:${slug}`] }]
          : [];
      });
    }

    return [readingThePick(raw, pick.flag, pick.field)];
  });
}

interface GrantPick {
  readonly flag: string;
  readonly choices: ReadonlyArray<Fields>;
  /** The field the pick keeps, and the field the grant reads. */
  readonly field: string;
  readonly granting: string;
  readonly namespace: string;
}

/** The one field besides `granting` the choices all hold; undefined when they hold none or several. */
function onlyOtherField(choices: ReadonlyArray<Fields>, granting: string | undefined): string | undefined {
  const [first] = choices;
  const fields = isFields(first?.['value']) ? Object.keys(first['value']).filter((each) => each !== granting) : [];

  return fields.length === 1 ? fields[0] : undefined;
}

/** The pick `raws` hold for `flag` when a grant reads one field of it and the other rules read exactly one other. */
function pickOf(raws: ReadonlyArray<unknown>, flag: string, choices: ReadonlyArray<Fields>): GrantPick | undefined {
  const granting = raws.map((raw) => grantedField(raw, flag)).find((found) => found !== undefined);
  const others = raws.filter((raw) => grantedField(raw, flag) === undefined && objectChoices(raw)?.flag !== flag);
  const [firstRead, ...moreReads] = [...new Set(others.flatMap((raw) => fieldsRead(raw, flag)))];
  const field = firstRead ?? onlyOtherField(choices, granting);
  const slugs = field === undefined ? [] : choices.map((choice) => slugOfChoice(choice, field));
  const unique = slugs.every((slug) => slug !== undefined) && new Set(slugs).size === slugs.length;

  if (granting === undefined || field === undefined || moreReads.length > 0 || field === granting || !unique) {
    return undefined;
  }

  return { flag, choices, field, granting, namespace: `${kebab(flag)}-${kebab(field)}` };
}

/**
 * `raws` with each object-valued `ChoiceSet` that a `GrantItem` of the item reads a field of made a plain pick of the
 * one other field the rules read (or, when none read one, the one the choices have), and the grant made for each choice. Any other `ChoiceSet`, and any other rule, is as it was.
 */
export function withGrantPicks(raws: ReadonlyArray<unknown>): ReadonlyArray<unknown> {
  let current = raws;

  for (const found of raws.map((raw) => objectChoices(raw))) {
    const others = current.filter((each) => objectChoices(each)?.flag !== found?.flag);

    const pick =
      found !== undefined && reads(others, found.flag) ? pickOf(current, found.flag, found.choices) : undefined;

    if (pick !== undefined) {
      current = fitted(current, pick);
    }
  }

  return current;
}
