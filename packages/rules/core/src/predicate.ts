import { issueParams, message } from '@pioneer/shared/kernel';
import * as z from 'zod';

import type { JsonValue } from './json-bounds';
import { RulesMessage } from './messages';
import { flattenPredicate } from './predicate-table';
import { RollOption } from './roll-option';

/** A number a comparison tests a numeric roll option against (`{ "gte": ["self:level", 5] }`). */
export const PredicateNumber = z.number().brand<'PredicateNumber'>();

export type PredicateNumber = z.infer<typeof PredicateNumber>;

/**
 * Foundry pf2e predicate syntax once parsed, stored as a node table (ADR-0094; evaluated as ADR-0002 says).
 * This file is the shape only; evaluation (three-valued, Kleene) lives in the engine.
 */
export type PredicateStatement = RollOption | PredicateComparison | PredicateCompound;

/** Compares the numeric suffix of a roll option (`self:level:5`) with a number or another option. */
export type ComparisonOperands = readonly [RollOption, RollOption | PredicateNumber];

export type PredicateComparison =
  | { readonly eq: ComparisonOperands }
  | { readonly gt: ComparisonOperands }
  | { readonly gte: ComparisonOperands }
  | { readonly lt: ComparisonOperands }
  | { readonly lte: ComparisonOperands };

export type PredicateCompound =
  | { readonly and: ReadonlyArray<PredicateStatement> }
  | { readonly or: ReadonlyArray<PredicateStatement> }
  | { readonly xor: ReadonlyArray<PredicateStatement> }
  | { readonly nand: ReadonlyArray<PredicateStatement> }
  | { readonly nor: ReadonlyArray<PredicateStatement> }
  | { readonly iff: ReadonlyArray<PredicateStatement> }
  | { readonly not: PredicateStatement }
  | { readonly if: PredicateStatement; readonly then: PredicateStatement };

/** Every statement in an array must hold; an empty array always holds. */
export type Predicate = ReadonlyArray<PredicateStatement>;

/** `RollOption` and `PredicateNumber` compiled to fast paths: the guards below run for every statement evaluated. */
const CompiledRollOption = z.compile(RollOption);
const CompiledPredicateNumber = z.compile(PredicateNumber);

/** Deepest JSON nesting a predicate may have (arrays and objects both count), so a walk of it can't exhaust the stack. */
export const PREDICATE_DEPTH_MAX = 32;

/** Where a node sits in a predicate's table. */
const NodeIndex = z.number().int().nonnegative().brand<'PredicateNodeIndex'>();

type NodeIndex = z.infer<typeof NodeIndex>;

/** JSON levels a node adds under a predicate. */
const Depth = z.number().int().nonnegative().brand<'PredicateDepth'>();

type Depth = z.infer<typeof Depth>;

const Operands = z.tuple([RollOption, z.union([RollOption, PredicateNumber])]);
const Children = z.array(NodeIndex).min(1).readonly();

/** One statement with its sub-statements named by position: no node holds another, so the schema has no cycle. */
const Node = z.union([
  RollOption,
  z.strictObject({ eq: Operands }),
  z.strictObject({ gt: Operands }),
  z.strictObject({ gte: Operands }),
  z.strictObject({ lt: Operands }),
  z.strictObject({ lte: Operands }),
  z.strictObject({ and: Children }),
  z.strictObject({ or: Children }),
  z.strictObject({ xor: Children }),
  z.strictObject({ nand: Children }),
  z.strictObject({ nor: Children }),
  z.strictObject({ iff: Children }),
  z.strictObject({ not: NodeIndex }),
  // oxlint-disable-next-line unicorn/no-thenable -- the conditional is { if, then } (ADR-0002); then is a statement, never a function
  z.strictObject({ if: NodeIndex, then: NodeIndex }),
]);

type Node = z.infer<typeof Node>;

/** A node that is not a bare roll option. */
type Operator = Exclude<Node, RollOption>;

/** An operator that reads a list of positions or compares two operands: neither `not` nor `if`. */
type PlainOperator = Exclude<Operator, { readonly not: NodeIndex } | { readonly if: NodeIndex }>;

/**
 * A predicate as stored: `nodes` lists every statement after the statements it is made of, and `roots` are the
 * positions of the ones that must all hold. Every node is used once, by a later node or by `roots`.
 */
const PredicateTable = z.strictObject({ nodes: z.array(Node).readonly(), roots: z.array(NodeIndex).readonly() });

type PredicateTable = z.infer<typeof PredicateTable>;

function isRollOptionNode(node: Node): node is RollOption {
  return CompiledRollOption.validate(node);
}

/** The positions a list operator reads, none for a comparison. */
function listChildren(node: PlainOperator): ReadonlyArray<NodeIndex> {
  if ('and' in node) {
    return node.and;
  }

  if ('or' in node) {
    return node.or;
  }

  if ('xor' in node) {
    return node.xor;
  }

  if ('nand' in node) {
    return node.nand;
  }

  if ('nor' in node) {
    return node.nor;
  }

  return 'iff' in node ? node.iff : [];
}

/** The positions a node reads, in order. */
function childrenOf(node: Node): ReadonlyArray<NodeIndex> {
  if (isRollOptionNode(node)) {
    return [];
  }

  if ('not' in node) {
    return [node.not];
  }

  return 'if' in node ? [node.if, node.then] : listChildren(node);
}

/** The most levels any of `positions` adds; a fold, so a table of any width is measured without spreading it onto the stack. */
function deepestOf(positions: ReadonlyArray<NodeIndex>, levels: ReadonlyArray<Depth>): Depth {
  let deepest = 0;

  for (const position of positions) {
    deepest = Math.max(deepest, levels[position] ?? 0);
  }

  return Depth.parse(deepest);
}

/** JSON levels a node adds under itself: an object is one, and so is each array it holds. */
function levelsOf(node: Node, levels: ReadonlyArray<Depth>): Depth {
  if (isRollOptionNode(node)) {
    return Depth.parse(0);
  }

  const deepest = deepestOf(childrenOf(node), levels);

  return Depth.parse('not' in node || 'if' in node ? 1 + deepest : 2 + deepest);
}

/** The statement a list operator or comparison is, with `children` the trees at its positions. */
function plainTree(node: PlainOperator, children: ReadonlyArray<PredicateStatement>): PredicateStatement {
  if ('and' in node) {
    return { and: children };
  }

  if ('or' in node) {
    return { or: children };
  }

  if ('xor' in node) {
    return { xor: children };
  }

  if ('nand' in node) {
    return { nand: children };
  }

  if ('nor' in node) {
    return { nor: children };
  }

  return 'iff' in node ? { iff: children } : node;
}

/** The statement a node is, with `children` the trees at its positions in order; undefined when it lacks them. */
function treeOf(node: Node, children: ReadonlyArray<PredicateStatement>): PredicateStatement | undefined {
  const [first, second] = children;

  if (isRollOptionNode(node)) {
    return node;
  }

  if ('not' in node) {
    return first === undefined ? undefined : { not: first };
  }

  if ('if' in node) {
    // oxlint-disable-next-line unicorn/no-thenable -- the conditional is { if, then } (ADR-0002); then is a statement, never a function
    return first === undefined || second === undefined ? undefined : { if: first, then: second };
  }

  return plainTree(node, children);
}

function reportMalformed(payload: z.core.ParsePayload): void {
  payload.issues.push({ code: 'custom', input: payload.value, ...issueParams(message(RulesMessage.PredicateTable)) });
}

function reportTooDeep(payload: z.core.ParsePayload): void {
  payload.issues.push({
    code: 'custom',
    input: payload.value,
    ...issueParams(message(RulesMessage.PredicateTooDeep, { maximum: PREDICATE_DEPTH_MAX })),
    abort: true,
  });
}

/** The trees built so far, the JSON levels each adds, and the positions already read by a later node. */
interface Built {
  readonly trees: Array<PredicateStatement>;
  readonly levels: Array<Depth>;
  readonly used: Set<NodeIndex>;
}

/** Whether every child is an earlier node, named once, that no other node has taken. */
function claimable(children: ReadonlyArray<NodeIndex>, position: NodeIndex, used: ReadonlySet<NodeIndex>): boolean {
  return !children.some((child, at) => child >= position || used.has(child) || children.indexOf(child) !== at);
}

/** Adds the next node to `built`; false when it reads a position it may not or lacks its children. */
function addNode({ trees, levels, used }: Built, node: Node): boolean {
  const children = childrenOf(node);

  const tree = claimable(children, NodeIndex.parse(trees.length), used)
    ? treeOf(
        node,
        children.flatMap((child) => trees[child] ?? []),
      )
    : undefined;

  if (tree === undefined) {
    return false;
  }

  for (const child of children) {
    used.add(child);
  }

  trees.push(tree);
  levels.push(levelsOf(node, levels));

  return true;
}

function buildNodes(nodes: ReadonlyArray<Node>): Built | undefined {
  const built: Built = { trees: [], levels: [], used: new Set() };

  return nodes.every((node) => addNode(built, node)) ? built : undefined;
}

/** The trees at `roots`, each node used once; undefined when a root is taken, missing, or a node is left over. */
function rootTrees(
  roots: ReadonlyArray<NodeIndex>,
  { trees, used }: Built,
): ReadonlyArray<PredicateStatement> | undefined {
  const picked = roots.flatMap((root) => {
    const tree = used.has(root) ? undefined : trees[root];

    used.add(root);

    return tree ?? [];
  });

  return picked.length === roots.length && used.size === trees.length ? picked : undefined;
}

/** What the predicate's table holds as trees, or undefined once an issue has said why it cannot be read. */
function readTable(
  table: PredicateTable,
  payload: z.core.ParsePayload,
  rootLevels: Depth,
): ReadonlyArray<PredicateStatement> | undefined {
  const built = buildNodes(table.nodes);
  const roots = built === undefined ? undefined : rootTrees(table.roots, built);

  if (built === undefined || roots === undefined) {
    reportMalformed(payload);

    return undefined;
  }

  const deepest = deepestOf(table.roots, built.levels);

  if (rootLevels + deepest > PREDICATE_DEPTH_MAX) {
    reportTooDeep(payload);

    return undefined;
  }

  return roots;
}

/** The table a tree is stored as; issues say why when it is not a predicate. */
function writeTable(tree: ReadonlyArray<PredicateStatement>, payload: z.core.ParsePayload): PredicateTable {
  const table = PredicateTable.safeParse(flattenPredicate(tree));

  if (table.success) {
    return table.data;
  }

  reportMalformed(payload);

  return { nodes: [], roots: [] };
}

/** Levels above a whole predicate's roots: the array that holds them. */
const PREDICATE_LEVELS = Depth.parse(1);

/** Levels above a single statement's root: none. */
const STATEMENT_LEVELS = Depth.parse(0);

/** A whole predicate: the statements that must all hold, stored as a table (`{ nodes, roots }`). */
export const Predicate: z.ZodType<Predicate> = z.codec(PredicateTable, z.custom<Predicate>(), {
  decode: (table, payload) => readTable(table, payload, PREDICATE_LEVELS) ?? z.NEVER,
  encode: (predicate, payload) => writeTable(predicate, payload),
});

/** One statement on its own, as a rule element's nested condition might hold it: a table with a single root. */
export const PredicateStatement: z.ZodType<PredicateStatement> = z.codec(
  PredicateTable,
  z.custom<PredicateStatement>(),
  {
    decode: (table, payload) => {
      const read = readTable(table, payload, STATEMENT_LEVELS);

      if (read === undefined) {
        return z.NEVER;
      }

      const [statement, ...others] = read;

      if (statement === undefined || others.length > 0) {
        reportMalformed(payload);

        return z.NEVER;
      }

      return statement;
    },
    encode: (statement, payload) => writeTable([statement], payload),
  },
);

/** Whether a statement is a bare roll option rather than a comparison or compound. */
export function isRollOptionStatement(statement: PredicateStatement): statement is RollOption {
  return CompiledRollOption.validate(statement);
}

/** Whether a comparison's right operand is another roll option rather than a number. */
export function isRollOptionOperand(operand: RollOption | PredicateNumber): operand is RollOption {
  return !CompiledPredicateNumber.validate(operand);
}

/** Whether a statement is a numeric or text comparison (`eq`, `gt`, `gte`, `lt`, `lte`) rather than an option or compound. */
export function isPredicateComparison(statement: PredicateStatement): statement is PredicateComparison {
  return (
    !isRollOptionStatement(statement) &&
    ('eq' in statement || 'gt' in statement || 'gte' in statement || 'lt' in statement || 'lte' in statement)
  );
}

/** A predicate from statements held as trees (code that builds them, rather than content that stores them). */
export function predicateOf(statements: ReadonlyArray<JsonValue>): Predicate {
  const table = flattenPredicate(statements);

  return Predicate.parse(table);
}
