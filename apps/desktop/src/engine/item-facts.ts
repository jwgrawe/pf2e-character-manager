/**
 * The facts an item's detail shows above its text: price, Bulk, hands, and for weapons, armour and shields the numbers
 * printed in their stat lines. Read from the entry's data as the content gives it; anything absent is left out.
 */
import { humanise } from './sheet-view';

type Fact = { readonly label: string; readonly value: string };

const COIN_ORDER = ['pp', 'gp', 'sp', 'cp'] as const;
const HANDS: Readonly<Record<string, string>> = { one: '1', two: '2', 'one-plus': '1+' };

function record(value: unknown): Readonly<Record<string, unknown>> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
}

function priceText(price: unknown): string | undefined {
  const coins = record(record(price)?.['coins']);

  if (coins === undefined) {
    return undefined;
  }

  const text = COIN_ORDER.filter((coin) => typeof coins[coin] === 'number' && coins[coin] !== 0)
    .map((coin) => `${String(coins[coin])} ${coin}`)
    .join(' ');
  const per = record(price)?.['per'];

  return text === '' ? undefined : typeof per === 'number' && per > 1 ? `${text} for ${per}` : text;
}

function bulkText(bulk: unknown, per: unknown): string | undefined {
  const text = bulk === 'light' ? 'L' : bulk === 'negligible' || bulk === 0 ? '—' : typeof bulk === 'number' ? String(bulk) : typeof bulk === 'string' ? bulk : undefined;

  return text === undefined ? undefined : typeof per === 'number' && per > 1 ? `${text} per ${per}` : text;
}

function damageText(damage: unknown): string | undefined {
  const parts = record(damage);

  if (parts === undefined || typeof parts['die'] !== 'string') {
    return undefined;
  }

  const dice = typeof parts['dice'] === 'number' ? parts['dice'] : 1;
  const type = typeof parts['damageType'] === 'string' ? ` ${parts['damageType']}` : '';

  return `${dice}${parts['die']}${type}`;
}

/** The facts of an item entry (equipment, weapon, armour, shield, consumable, …); empty for anything else. */
export function itemFacts(data: Readonly<Record<string, unknown>>): ReadonlyArray<Fact> {
  const facts: Array<Fact> = [];
  const add = (label: string, value: string | undefined): void => {
    if (value !== undefined && value !== '') facts.push({ label, value });
  };
  const usage = record(data['usage']);
  const signed = (value: unknown): string | undefined => (typeof value === 'number' ? (value >= 0 ? `+${value}` : `−${-value}`) : undefined);
  const number = (value: unknown): string | undefined => (typeof value === 'number' ? String(value) : undefined);

  add('Price', priceText(data['price']));
  add('Bulk', bulkText(data['bulk'], data['bulkPer']));
  add('Hands', typeof usage?.['hands'] === 'string' ? (HANDS[usage['hands']] ?? usage['hands']) : undefined);
  add('Usage', typeof usage?.['type'] === 'string' && usage['type'] !== 'held' ? humanise(usage['type']) : undefined);
  add('Category', typeof data['category'] === 'string' ? humanise(data['category']) : undefined);
  add('Group', typeof data['group'] === 'string' ? humanise(data['group']) : undefined);
  add('Damage', damageText(data['damage']));
  add('Range', typeof data['range'] === 'number' ? `${data['range']} feet` : undefined);
  add('Reload', number(data['reload']));
  add('AC bonus', signed(data['acBonus']));
  add('Dex cap', signed(data['dexCap']));
  add('Check penalty', typeof data['checkPenalty'] === 'number' && data['checkPenalty'] !== 0 ? signed(data['checkPenalty']) : undefined);
  add('Speed penalty', typeof data['speedPenalty'] === 'number' && data['speedPenalty'] !== 0 ? `${data['speedPenalty']} feet` : undefined);
  add('Strength', number(data['strength']));
  add('Hardness', number(data['hardness']));
  add('Hit Points', typeof data['hitPoints'] === 'number' && typeof data['hardness'] === 'number' ? String(data['hitPoints']) : undefined);

  return facts;
}

/** Content kinds whose detail shows `itemFacts`. */
export const ITEM_KINDS: ReadonlySet<string> = new Set(['equipment', 'weapon', 'armor', 'shield', 'consumable', 'treasure', 'kit', 'backpack', 'container']);
