# rules-predicate

Evaluates Foundry rule predicates (the `predicate` arrays on rule elements) against a set of roll-option facts, under
Kleene's three-valued logic (ADR-0002). A result is `true`, `false` or `unknown`: `unknown` means the answer depends
on facts nobody has supplied yet, such as terrain or the action being taken. Pure domain code (`scope:rules`,
`type:domain`, `platform:any`).

Import from `@pioneer/rules/predicate`.

## Public API

| Area       | Exports                                                                                                                                                                                                              |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Evaluate   | `evaluatePredicate`, `evaluateStatement`, `Truth`, `PredicateFacts`, `OptionValue`                                                                                                                                   |
| Trace      | `tracePredicate`, `PredicateTrace`, `StatementTrace` (every statement's verdict, to show why a predicate came out as it did)                                                                                         |
| Namespaces | `namespaceTable`, `NamespaceTable`, `namespaceOf`, `kindOf`, `withKnown`, `predicateOptions`. A missing option is `false` in a known namespace and `unknown` in a situational one                                    |
| Summary    | `summarisePredicate` (when the predicate would hold, as data), `PredicateSummary`, `SummaryKind`, `Negated`, `formatSummary`, `ListStyle`, `SummaryFormat` (the UI turns a summary into text in the viewer's locale) |
| Messages   | `PredicateMessage` keys, `predicateMessages` (the `en` bundle), `predicateMessageLoaders`                                                                                                                            |
