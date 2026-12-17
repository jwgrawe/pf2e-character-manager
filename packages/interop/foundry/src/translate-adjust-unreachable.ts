import type { Fields } from './translate-choice-reads';

/**
 * The roll options Pioneer reads of a modifier line or a target, not once for the character: an `AdjustModifier` whose
 * predicate reads one is never true when the engine checks it, so it stays in the backlog.
 */
const PER_LINE_OPTION = /"(?:bonus|penalty|target):/u;

/** The worn armour's bonus lines Foundry's `AdjustModifier` names by slug, which Pioneer emits as one `armor-bonus` line. */
const ARMOR_BONUS_SLUGS: ReadonlySet<string> = new Set(['bands-of-force', 'explorers-clothing', 'mage-armor']);

/** Whether an `AdjustModifier` reads a per-line condition or an armour line Pioneer names differently, so it cannot apply. */
export function adjustsUnreachable(raw: Fields): boolean {
  const { slug, selector, predicate } = raw;
  const armor = selector === 'ac' && typeof slug === 'string' && ARMOR_BONUS_SLUGS.has(slug);

  return armor || (predicate !== undefined && PER_LINE_OPTION.test(JSON.stringify(predicate)));
}
