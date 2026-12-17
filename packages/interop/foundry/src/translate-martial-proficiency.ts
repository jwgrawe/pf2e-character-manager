import { RuleElementKey } from '@pioneer/rules/rule-elements';
import { Proficiency } from '@pioneer/rules/sdk';

import { slugify } from './foundry-slug';
import { isFields } from './translate-choice-reads';
import type { Fields } from './translate-choice-reads';

/**
 * Foundry's `MartialProficiency` (ADR-0008): a missing `slug` is read from the label, as Foundry does. A definition that
 * reads a pick or an actor flag stays untranslated.
 */

const RANKS: ReadonlyArray<Proficiency> = [
  Proficiency.Trained,
  Proficiency.Expert,
  Proficiency.Master,
  Proficiency.Legendary,
];

/** The label an element's `display` carries, when it has one. */
function labelOf(raw: Fields): string | undefined {
  const { display } = raw;

  return isFields(display) && typeof display['label'] === 'string' ? display['label'] : undefined;
}

/** The rank a number names (1 is trained); any other value as it is. */
function rankOf(value: unknown): unknown {
  return typeof value === 'number' && Number.isInteger(value) ? (RANKS[value - 1] ?? value) : value;
}

/** A `MartialProficiency` with its slug from its label and its rank by name; any other element as it is. */
export function withMartialProficiency<Raw>(raw: Raw): Raw | Fields {
  if (!isFields(raw) || raw['key'] !== RuleElementKey.MartialProficiency) {
    return raw;
  }

  const label = labelOf(raw);
  const slug = raw['slug'] ?? (label === undefined ? undefined : slugify(label));
  const named = slug === undefined ? raw : { ...raw, slug };

  return 'value' in named ? { ...named, value: rankOf(named['value']) } : named;
}
