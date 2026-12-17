import type { JsonValue, PredicateTableJson } from '@pioneer/rules/core';
import { flattenPredicate, Predicate, PredicateStatement } from '@pioneer/rules/core';

/** A predicate written in Foundry's nested spelling, as the table it is stored as. */
export function predicateTable(tree: JsonValue): PredicateTableJson {
  return flattenPredicate(tree) ?? { nodes: [], roots: [] };
}

/** A predicate written in Foundry's nested spelling, parsed. */
export function predicateFrom(tree: JsonValue): Predicate {
  return Predicate.parse(predicateTable(tree));
}

/** One statement written in Foundry's nested spelling, parsed. */
export function statementFrom(tree: JsonValue): PredicateStatement {
  return PredicateStatement.parse(predicateTable([tree]));
}
