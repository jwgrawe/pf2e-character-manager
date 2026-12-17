/* oxlint-disable pioneer/no-primitive-domain-types -- the table is plain JSON read before any schema brands it: keys are strings and positions numbers */
import type { JsonValue } from './json-bounds';

/** A predicate written as a table: each node names its children by position, and `roots` are the statements that must all hold. */
// oxlint-disable-next-line typescript/consistent-type-definitions -- an interface has no index signature, so it would not fit a spec's JSON type
export type PredicateTableJson = {
  readonly nodes: ReadonlyArray<TableJson>;
  readonly roots: ReadonlyArray<number>;
};

/** JSON a table holds: scalars, arrays and objects of them, with no undefined, so any spec's JSON type takes it. */
export type TableJson =
  string | number | boolean | null | ReadonlyArray<TableJson> | { readonly [key: string]: TableJson };

const LIST_OPERATORS: ReadonlySet<string> = new Set(['and', 'or', 'xor', 'nand', 'nor', 'iff']);

/** How one statement divides into the statements under it: none for a roll option or comparison. */
interface Division {
  readonly children: ReadonlyArray<JsonValue>;
  /** The node, given the table positions of `children` in order. */
  readonly node: (positions: ReadonlyArray<number>) => JsonValue;
}

function isRecord(value: JsonValue): value is Readonly<Record<string, JsonValue>> {
  return Object(value) === value && !Array.isArray(value);
}

function leaf(value: JsonValue): Division {
  return { children: [], node: () => value };
}

/** The division of an object with one key: a list operator, a negation, or a leaf. */
function singleKey(key: string, operand: JsonValue, value: JsonValue): Division {
  if (LIST_OPERATORS.has(key) && Array.isArray(operand)) {
    const children: ReadonlyArray<JsonValue> = operand;

    return { children, node: (positions) => ({ [key]: positions }) };
  }

  if (key === 'not') {
    return { children: [operand], node: ([child]) => ({ not: child }) };
  }

  return leaf(value);
}

function conditional(condition: JsonValue, consequence: JsonValue): Division {
  return {
    children: [condition, consequence],
    // oxlint-disable-next-line unicorn/no-thenable -- the conditional is { if, then } (ADR-0002); then is a statement, never a function
    node: ([ifPosition, thenPosition]) => ({ if: ifPosition, then: thenPosition }),
  };
}

function divisionOf(value: JsonValue): Division | undefined {
  if (!isRecord(value)) {
    return Array.isArray(value) ? undefined : leaf(value);
  }

  const [first, second, ...rest] = Object.entries(value);

  if (first === undefined || rest.length > 0) {
    return undefined;
  }

  const [key, operand] = first;

  if (second === undefined) {
    return singleKey(key, operand, value);
  }

  return key === 'if' && second[0] === 'then' ? conditional(operand, second[1]) : undefined;
}

interface Frame {
  readonly division: Division;
  readonly positions: Array<number>;
}

/** Closes the top frame: its node joins the table and its position goes to the frame under it. */
function close(stack: Array<Frame>, nodes: Array<JsonValue>): void {
  const top = stack.pop();

  if (top === undefined) {
    return;
  }

  const position = nodes.push(top.division.node(top.positions)) - 1;

  stack.at(-1)?.positions.push(position);
}

/** Moves one frame on: into its next child, or out of it once each child has a position. False when a child is not a statement. */
function step(stack: Array<Frame>, nodes: Array<JsonValue>): boolean {
  const top = stack.at(-1);
  const next = top?.division.children[top.positions.length];

  if (top === undefined || top.positions.length >= top.division.children.length) {
    close(stack, nodes);

    return true;
  }

  const child = divisionOf(next);

  if (child !== undefined) {
    stack.push({ division: child, positions: [] });
  }

  return child !== undefined;
}

/** Adds `root` and what is under it to `nodes`, children before their parent; its position, or undefined when it is not a statement. */
function addStatement(root: JsonValue, nodes: Array<JsonValue>): number | undefined {
  const first = divisionOf(root);

  if (first === undefined) {
    return undefined;
  }

  const stack: Array<Frame> = [{ division: first, positions: [] }];

  while (stack.length > 0) {
    if (!step(stack, nodes)) {
      return undefined;
    }
  }

  return nodes.length - 1;
}

/**
 * A predicate in Foundry's nested spelling as a table, children before their parent so a reader never meets a node it
 * has not built. Iterative, so input of any depth is flattened without a stack overflow; undefined when it is not a
 * predicate (the caller keeps the original).
 */
export function flattenPredicate(statements: JsonValue): PredicateTableJson | undefined {
  if (!Array.isArray(statements)) {
    return undefined;
  }

  const list: ReadonlyArray<JsonValue> = statements;
  const nodes: Array<JsonValue> = [];
  const roots: Array<number> = [];

  for (const statement of list) {
    const position = addStatement(statement, nodes);

    if (position === undefined) {
      return undefined;
    }

    roots.push(position);
  }

  // A round trip drops the undefined JsonValue allows and gives the table the narrower type.
  // oxlint-disable-next-line typescript/no-unsafe-assignment, unicorn/prefer-structured-clone -- JSON.parse is how undefined is dropped; structuredClone keeps it
  const table: PredicateTableJson = JSON.parse(JSON.stringify({ nodes, roots }));

  return table;
}

/* oxlint-disable anti-slop/no-runtime-typeof, anti-slop/no-unknown-parameters, quality/no-unknown-returns, quality/no-unsafe-dictionary-type, pioneer/no-primitive-domain-types -- importer boundary: rule JSON from Foundry is untyped until the rule schema parses it */

const PREDICATE_SLOTS: ReadonlySet<string> = new Set([
  'predicate',
  'prerequisitePredicate',
  'when',
  'requirements',
  'definition',
  'filter',
]);

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return Object(value) === value && !Array.isArray(value);
}

function readsAsPredicate(list: ReadonlyArray<unknown>): boolean {
  return list.every((each) => typeof each === 'string' || (isObject(each) && typeof each['type'] !== 'string'));
}

/** Whether `key` of a rule holds a predicate: the shared slots, `items` of an alteration, `strikes` of a strike adjustment. */
function isSlot(key: string, ruleKey: string | undefined): boolean {
  return (
    PREDICATE_SLOTS.has(key) ||
    (key === 'items' && ruleKey === 'ItemAlteration') ||
    (key === 'strikes' && ruleKey === 'AdjustStrike')
  );
}

function tabledValue(value: unknown, owner: string | undefined): unknown {
  if (Array.isArray(value)) {
    return value.map((each) => tabledValue(each, undefined));
  }

  if (!isObject(value)) {
    return value;
  }

  const ruleKey = typeof value['key'] === 'string' ? value['key'] : owner;

  return Object.fromEntries(
    Object.entries(value).map(([key, each]) => {
      const table =
        isSlot(key, ruleKey) && Array.isArray(each) && readsAsPredicate(each) ? flattenPredicate(each) : undefined;

      return [key, table ?? tabledValue(each, ruleKey)];
    }),
  );
}

/**
 * A rule element as Foundry spells it, with every predicate written as nested statements, stored as the node tables
 * a rule element is read from.
 */
export function tabledRule(rule: unknown): unknown {
  return tabledValue(rule, undefined);
}

/* oxlint-enable anti-slop/no-runtime-typeof, anti-slop/no-unknown-parameters, quality/no-unknown-returns, quality/no-unsafe-dictionary-type, pioneer/no-primitive-domain-types */
