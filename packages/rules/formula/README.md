# rules-formula

Parser and evaluator for the formulas in Foundry rules data (such as `floor(@actor.level / 2)`). A formula may call
only the functions in `FormulaFunction` (a `Math` subset plus pf2e's `ternary`, `eq`, `gte`, ...). It runs under hard
limits on length, nesting, node count and value size, so no content can make it expensive. Pure domain code
(`scope:rules`, `type:domain`, `platform:any`); errors are message descriptors with a 1-based text position.

Import from `@pioneer/rules/formula`.

## Public API

| Area      | Exports                                                                                                                       |
| --------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Parse     | `parseFormula` (returns `ParseOutcome`), `FormulaText`                                                                        |
| Evaluate  | `evaluate` (returns `EvaluateOutcome`), `ResolveReference` (supplies each `@` reference's value, or `undefined` when unknown) |
| Inspect   | `references` (every `@` reference with its position), `printFormula`, `FormulaNode` and its node types                        |
| Functions | `FormulaFunction`, `ARITY`, `Arity`, `ArgumentCount`                                                                          |
| Units     | `FormulaValue`, `FormulaNumber`, `ReferencePath`, `TextPosition` and the `*_MAX` limits                                       |
| Messages  | `FormulaMessage` keys, `formulaMessages` (the `en` bundle), `formulaMessageLoaders`                                           |
