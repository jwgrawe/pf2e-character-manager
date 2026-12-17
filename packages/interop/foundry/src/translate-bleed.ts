import { isFields } from './translate-choice-reads';
import type { Fields } from './translate-choice-reads';

/**
 * Bleed is dealt as persistent damage, but Foundry's `DamageDice` for it often names no `category` (a blood-drinker
 * blade's Drink Life, a bloodletting kukri). Pioneer's dice read persistence only from the category, so a bleed die
 * with none is persistent here, on a weapon (a monster's own bleed die, which may be dealt at once, is left as it is); a
 * die that names its category keeps it.
 */
export function withPersistentBleed<Raw>(raw: Raw, weapon: boolean | undefined): Raw | Fields {
  if (weapon !== true || !isFields(raw)) {
    return raw;
  }

  const { key, damageType, category } = raw;

  return key === 'DamageDice' && damageType === 'bleed' && category === undefined
    ? { ...raw, category: 'persistent' }
    : raw;
}
