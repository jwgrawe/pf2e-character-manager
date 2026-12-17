/** Play edits in words, for the session's action log. Pure. */
import type { PlayCommand } from '@pioneer/character/domain';

import { humanise } from './sheet-view';

const POOLS: Readonly<Record<string, string>> = { 'hero-points': 'hero point', 'focus-points': 'focus point' };

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

/** What a use key names: an innate spell, a tracker, a wand, or a feat, action or item activation. */
function useName(key: string, names: ReadonlyMap<string, string>): string {
  const [head, ...rest] = key.split(':');

  if (head === 'innate') {
    return names.get(rest[1] ?? '') ?? 'an innate spell';
  }

  if (head === 'tracker') {
    return humanise(rest.join(':'));
  }

  if (head === 'wand') {
    return names.get(rest[0] ?? '') ?? 'a wand';
  }

  return names.get(key) ?? names.get(head ?? '') ?? humanise(key);
}

/** One play edit in a few words: "Took 5 damage", "Frightened 2 added", "Spent a rank 1 slot (Wizard)". */
export function playLabel(command: PlayCommand, names: ReadonlyMap<string, string>): string {
  switch (command.field) {
    case 'damage':
      return `Took ${Number(command.damage.taken)} damage`;
    case 'heal':
      return `Healed ${Number(command.amount)}`;
    case 'setHp':
      return `Hit Points set to ${Number(command.current)}`;
    case 'setTempHp':
      return `Temporary Hit Points set to ${Number(command.temp)}`;
    case 'recoveryCheck':
      return `Recovery check: ${humanise(String(command.degree))}`;
    case 'setDying':
      return `Dying set to ${Number(command.dying)}`;
    case 'setWounded':
      return `Wounded set to ${Number(command.wounded)}`;
    case 'setDoomed':
      return `Doomed set to ${Number(command.doomed)}`;
    case 'spendResource':
      return `Spent ${plural(Number(command.amount), POOLS[command.resource] ?? command.resource)}`;
    case 'regainResource':
      return `Regained ${plural(Number(command.amount), POOLS[command.resource] ?? command.resource)}`;
    case 'setResource':
      return `${humanise(command.resource)} set to ${Number(command.current)}`;
    case 'spendSlot':
    case 'refundSlot': {
      const [entry, ...rest] = String(command.slot).split(':');

      return `${command.field === 'spendSlot' ? 'Spent' : 'Refunded'} a rank ${rest.at(-1) ?? '?'} slot (${humanise(entry ?? '')})`;
    }
    case 'spendUse':
      return `Used ${useName(String(command.use), names)}`;
    case 'refundUse':
      return `Took back a use of ${useName(String(command.use), names)}`;
    case 'resetUse':
      return `Reset ${useName(String(command.use), names)}`;
    case 'addCondition': {
      const name = names.get(String(command.condition.condition)) ?? 'A condition';

      return `${name}${command.condition.value === undefined ? '' : ` ${Number(command.condition.value)}`} added`;
    }
    case 'setConditionValue':
      return `Condition set to ${Number(command.value)}`;
    case 'removeCondition':
      return 'Condition removed';
    case 'rest':
      return 'Rest';
    case 'dailyPreparations':
      return 'Daily preparations';
    case 'refocus':
      return 'Refocus';
    case 'startSession':
      return 'Start of session';
    case 'castPrepared':
    case 'uncastPrepared': {
      const [, entry, ...rest] = String(command.slot).split(':');
      const rank = rest.at(-2) ?? '?';
      const name = names.get(String(command.slot)) ?? 'a spell';

      return `${command.field === 'castPrepared' ? 'Cast' : 'Took back the cast of'} ${name} (rank ${rank} ${humanise(entry ?? '')} slot)`;
    }
    case 'castStaff':
    case 'uncastStaff': {
      // A spontaneous caster's staff cast also spends one of its slots (`sorcerer:3`).
      const [entry, rank] = command.slot === undefined ? [] : String(command.slot).split(':');
      const paid = entry === undefined ? '' : ` (1 charge and a rank ${rank ?? '?'} ${humanise(entry)} slot)`;

      return `${command.field === 'castStaff' ? 'Cast' : 'Took back the cast of'} ${names.get(String(command.spell)) ?? 'a spell'} from ${names.get(String(command.item)) ?? 'a staff'}${paid}`;
    }
    case 'setToggle':
      return `${humanise(String(command.toggle).split(':').at(-1) ?? '')} ${command.state.on ? `set${command.state.suboption === undefined ? ' on' : ` to ${humanise(String(command.state.suboption))}`}` : 'off'}`;
    default:
      return humanise(command.field);
  }
}
