import { isLangKey, isUnresolved, localize, UnresolvedTextReason } from './foundry-lang';
import type { LangValues, UnresolvedKey } from './foundry-lang';
import type { FoundryLang } from './foundry-release';
import { withMartialProficiency } from './translate-martial-proficiency';

/**
 * The lang keys in a rule element resolved to English text (`foundry-lang.ts`), and a modifier's `label` as Pioneer's
 * `display.label`.
 */

/** What resolving a key needs: the lang table, and the values Foundry formats a label with. */
export interface TextContext {
  readonly lang: FoundryLang;
  readonly values: LangValues;
}

/** A field or array item left out because its lang key did not resolve. */
const OMITTED = Symbol('omitted');

/** A string's text when it is a lang key, else the string; `OMITTED`, reported, when the key does not resolve. */
function localizedString(
  value: string,
  context: TextContext,
  unresolved: Array<UnresolvedKey>,
): string | typeof OMITTED {
  if (!isLangKey(value)) {
    return value;
  }

  const text = localize(context.lang, value, context.values);

  if (isUnresolved(text)) {
    unresolved.push(text);

    return OMITTED;
  }

  return text.text;
}

/** `value` with each lang key in it resolved; one that does not resolve is reported and its field or item left out. */
function localized(value: unknown, context: TextContext, unresolved: Array<UnresolvedKey>): unknown {
  if (typeof value === 'string') {
    return localizedString(value, context, unresolved);
  }

  if (Array.isArray(value)) {
    return value.map((item) => localized(item, context, unresolved)).filter((item) => item !== OMITTED);
  }

  if (typeof value !== 'object' || value === null) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value)
      .map(([field, item]) => [field, localized(item, context, unresolved)])
      .filter(([, item]) => item !== OMITTED),
  );
}

/** `raw` with Foundry's base `label` (a modifier's breakdown line, a toggle) as Pioneer's `display.label`. */
function withDisplayLabel<Raw>(raw: Raw): Raw | Readonly<Record<string, unknown>> {
  if (typeof raw !== 'object' || raw === null || !('label' in raw) || typeof raw.label !== 'string') {
    return raw;
  }

  const { label, ...rest } = raw;
  const display = 'display' in raw && typeof raw.display === 'object' ? raw.display : {};

  return { ...rest, display: { ...display, label } };
}

const withLabel = <Raw>(raw: Raw): Raw | Readonly<Record<string, unknown>> =>
  withMartialProficiency(withDisplayLabel(raw));

/** A rule element with its text resolved, and the keys that did not resolve. */
export interface LocalizedRule {
  readonly text: unknown;
  readonly unresolved: ReadonlyArray<UnresolvedKey>;
}

/** `withLabel` of `raw` with each lang key in it resolved. */
export function localizedRule(raw: unknown, context: TextContext): LocalizedRule {
  const unresolved: Array<UnresolvedKey> = [];

  return { text: withLabel(localized(raw, context, unresolved)), unresolved };
}

/**
 * The keys of an element kept for the backlog that are worth a text gap of their own: one the lang table lacks. A key
 * only play can fill is no fault of the import, and the backlog keeps the element with it as Foundry wrote it.
 */
export function backlogged(keys: ReadonlyArray<UnresolvedKey>): ReadonlyArray<UnresolvedKey> {
  return keys.filter(({ reason }) => reason === UnresolvedTextReason.MissingKey);
}
