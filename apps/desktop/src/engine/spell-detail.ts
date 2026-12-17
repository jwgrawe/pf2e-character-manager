/**
 * The facts of a spell or ritual as its details show them: rank, traditions, cast, range, area, targets, defense,
 * duration and heightening. Read loosely from the entry's `data` (the content schema already checked it), so an entry of
 * an older pack shape shows what it has and leaves the rest out. Pure: no I/O.
 */
import { humanise } from './sheet-view';

type Data = Readonly<Record<string, unknown>>;

export interface Fact {
  readonly label: string;
  readonly value: string;
}

const COSTS: Readonly<Record<string, string>> = { one: '1 action', two: '2 actions', three: '3 actions', free: 'free action', reaction: 'reaction' };
const COUNTS: Readonly<Record<string, string>> = { one: '1', two: '2', three: '3' };

function record(value: unknown): Data | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : undefined;
}

function list(value: unknown): ReadonlyArray<unknown> {
  return Array.isArray(value) ? value : [];
}

function timeText(count: unknown, unit: unknown): string {
  const many = Number(count) !== 1;

  return `${String(count)} ${String(unit)}${many && !String(unit).endsWith('s') ? 's' : ''}`;
}

/** `1 action`, `1 to 3 actions`, `10 minutes`, `2 actions or 1 minute`. */
export function castText(time: unknown): string | undefined {
  const value = record(time);

  if (value === undefined) {
    return undefined;
  }

  switch (value['type']) {
    case 'actions': {
      const cost = String(value['cost']);

      return value['upTo'] === undefined ? (COSTS[cost] ?? cost) : `${COUNTS[cost] ?? cost} to ${COUNTS[String(value['upTo'])] ?? String(value['upTo'])} actions`;
    }
    case 'time':
      return timeText(value['count'], value['unit']);
    case 'either':
      return list(value['options']).flatMap((option) => castText(option) ?? []).join(' or ');
    default:
      return undefined;
  }
}

/** `30 feet`, `touch`, `touch or 30 feet`. */
export function rangeText(range: unknown): string | undefined {
  const value = record(range);

  if (value === undefined) {
    return undefined;
  }

  switch (value['type']) {
    case 'feet':
      return `${String(value['feet'])} feet`;
    case 'miles':
      return `${String(value['miles'])} mile${Number(value['miles']) === 1 ? '' : 's'}`;
    case 'either':
      return list(value['options']).flatMap((option) => rangeText(option) ?? []).join(' or ');
    default:
      return typeof value['type'] === 'string' ? value['type'] : undefined;
  }
}

function areaText(area: unknown): string | undefined {
  const value = record(area);

  if (value === undefined) {
    return undefined;
  }

  const width = value['width'] === undefined ? '' : ` (${String(value['width'])} feet wide)`;

  return `${String(value['size'])}-foot ${String(value['shape'])}${width}`;
}

function targetText(target: unknown): string {
  const value = record(target) ?? {};
  const count = value['count'] === 'all' ? 'all' : value['count'] === 'any' ? 'any number of' : String(value['count']);
  const qualifiers = list(value['qualifiers']).map(String);
  const traits = list(value['traits']).map(String);
  const kind = humanise(String(value['of'] ?? 'creature')).toLowerCase();
  const plural = value['count'] !== 1 ? (kind.endsWith('y') ? `${kind.slice(0, -1)}ies` : `${kind}s`) : kind;

  return [value['upTo'] === true ? 'up to' : '', count, ...qualifiers, ...traits, plural].filter((part) => part !== '').join(' ');
}

function targetsText(targets: unknown): string | undefined {
  const value = record(targets);

  if (value === undefined) {
    return undefined;
  }

  const any = list(value['any']).map(targetText).join(' or ');
  const plus = list(value['plus']).map(targetText).join(' or ');
  const you = value['you'] === 'and' ? 'you and ' : value['you'] === 'or' ? 'you or ' : '';

  return `${you}${any}${plus === '' ? '' : ` plus ${plus}`}`;
}

const UNTIL: Readonly<Record<string, string>> = {
  'turn-end': 'until the end of your turn',
  'next-turn-start': 'until the start of your next turn',
  'next-turn-end': 'until the end of your next turn',
  'daily-preparations': 'until your next daily preparations',
};

/** `1 minute`, `sustained up to 1 minute`, `until the end of your next turn`. */
export function durationText(duration: unknown): string | undefined {
  const value = record(duration);

  if (value === undefined) {
    return undefined;
  }

  switch (value['type']) {
    case 'time':
      return `${value['sustained'] === true ? 'sustained up to ' : value['upTo'] === true ? 'up to ' : ''}${timeText(value['count'], value['unit'])}`;
    case 'rolled':
      return `${String(value['dice'])}${String(value['die'])} ${String(value['unit'])}s`;
    case 'until': {
      const text = UNTIL[String(value['until'])] ?? humanise(String(value['until'])).toLowerCase();

      return value['of'] === 'target' ? text.replace('your', "the target's") : text;
    }
    case 'either':
      return list(value['options']).flatMap((option) => durationText(option) ?? []).join(' or ');
    default:
      return typeof value['type'] === 'string' ? value['type'] : undefined;
  }
}

function defenseText(defense: unknown): string | undefined {
  const value = record(defense);

  if (value === undefined) {
    return undefined;
  }

  const save = record(value['save']);
  const parts = [
    ...(save === undefined ? [] : [`${save['basic'] === true ? 'basic ' : ''}${humanise(String(save['statistic']).replace(/^save:/u, ''))}`]),
    ...(value['against'] === undefined ? [] : [String(value['against']) === 'ac' ? 'AC' : humanise(String(value['against']).replace(/^save:/u, ''))]),
  ];

  return parts.length === 0 ? undefined : parts.join(', ');
}

function heighteningText(heightening: unknown): string | undefined {
  const value = record(heightening);

  if (value === undefined) {
    return undefined;
  }

  if (value['type'] === 'interval') {
    const damage = list(value['damage'])
      .map((part) => {
        const each = record(part) ?? {};

        return `${String(each['dice'] ?? '')}${String(each['die'] ?? '')}${each['type'] === undefined ? '' : ` ${String(each['type'])}`}`.trim();
      })
      .filter((text) => text !== '');
    const area = value['area'] === undefined ? [] : [`area +${String(value['area'])} feet`];

    return `+${String(value['interval'])}: ${[...damage.map((text) => `+${text}`), ...area].join(', ') || 'see text'}`;
  }

  if (value['type'] === 'fixed') {
    return list(value['ranks'])
      .map((rank) => `rank ${String(record(rank)?.['rank'] ?? '?')}`)
      .join(', ')
      .replace(/^/u, 'changes at ');
  }

  return undefined;
}

/** The facts the details of a spell (or ritual) list, in the order a stat block prints them. */
export function spellFacts(data: Data, castRank?: number): Array<Fact> {
  const facts: Array<Fact> = [];
  const add = (label: string, value: string | undefined): void => {
    if (value !== undefined && value !== '') {
      facts.push({ label, value });
    }
  };

  add('Rank', data['rank'] === undefined ? undefined : `${String(data['rank'])}${castRank !== undefined && castRank !== Number(data['rank']) ? ` (cast at ${castRank})` : ''}`);
  add('Traditions', list(data['traditions']).map(String).join(', '));
  add('Cast', castText(data['time']));
  add('Cost', typeof data['cost'] === 'string' ? data['cost'] : undefined);
  add('Range', rangeText(data['range']));
  add('Area', areaText(data['area']));
  add('Targets', targetsText(data['targets']));
  add('Defense', defenseText(data['defense']));
  add('Duration', durationText(data['duration']));
  add('Heightened', heighteningText(data['heightening']));

  const primary = record(data['primary']);

  if (primary !== undefined) {
    add('Primary check', list(primary['skills']).map((skill) => humanise(String(skill).replace(/^skill:/u, ''))).join(' or '));
  }

  return facts;
}
