# rules-dice

Dice for the rules engine: parse an expression, roll it, apply fortune and misfortune, work out the degree of success
and apply the damage to a target. Pure domain code (`scope:rules`, `type:domain`, `platform:any`). User-facing text
comes out as message descriptors (ADR-0009), never as strings.

Import from `@pioneer/rules/dice`.

## Public API

| Area              | Exports                                                                                                                                                                                              |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Expression        | `parseDiceExpression` (returns `ParseOutcome`: `ParseSuccess` or `ParseFailure` with a 1-based position), `formatExpression`, `formatTerm`, `DiceExpression`, `Term`, `DiceTerm`, `FlatTerm`, `Keep` |
| Rolling           | `rollDice`, `RollResult` (keeps every die and which were kept, so a log can say why the total is what it is), `cryptoRandom`, `RandomSource`                                                         |
| Fortune           | `rollWithFortune`, `FortunedRoll`, `RollMode`, `FortuneSources`, `NO_FORTUNE`                                                                                                                        |
| Degree of success | `degreeOfSuccess`, `checkOutcome`, `naturalD20`, `DegreeAdjustment`, `DegreeResult`, `DegreeStep`                                                                                                    |
| Damage            | `applyDamage`, `DamageApplication`, `DamageInstance`, `DamageOptions`, `DamageTarget`, `NO_DEFENCES`                                                                                                 |
| Units             | Zod brands and limits (`DieSize`, `DiceCount`, `RollTotal`, `DICE_COUNT_MAX`, ...)                                                                                                                   |
| Messages          | `DiceMessage` keys, `diceMessages` (the `en` bundle), `diceMessageLoaders`                                                                                                                           |

Randomness is injected through `RandomSource`; tests pass a fake, production passes `cryptoRandom`.
