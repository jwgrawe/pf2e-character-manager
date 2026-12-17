export {
  DamageCategory,
  DamageCategorySchema,
  DamageTags,
  DiceExpression,
  DiceTerm,
  FlatTerm,
  Keep,
  KeepMode,
  KeepModeSchema,
  Sign,
  SignSchema,
  Term,
  TermKind,
} from './expression';

export {
  FortunedRoll,
  FortuneRollEntry,
  type FortuneSources,
  NO_FORTUNE,
  RollMode,
  RollModeSchema,
  rollWithFortune,
  substituteDie,
} from './fortune';

export {
  type CheckOutcome,
  checkOutcome,
  DegreeAdjustment,
  DegreeResult,
  DegreeStep,
  DegreeStepKind,
  DegreeStepKindSchema,
  degreeOfSuccess,
  naturalD20,
} from './degree';

export {
  applyDamage,
  DamageApplication,
  DamageInstance,
  type DamageOptions,
  DamageTarget,
  NO_DEFENCES,
} from './damage';

export { formatExpression, formatTerm } from './format';

export { DiceMessage } from './messages';

export { type ParseFailure, type ParseOutcome, type ParseSuccess, parseDiceExpression } from './parse';

export { cryptoRandom, type RandomSource } from './random';

export { DiceTermResult, DieResult, FlatTermResult, rollDice, RollResult, TermResult } from './roll';

export {
  DamageTotal,
  DICE_COUNT_MAX,
  DICE_COUNT_MIN,
  DiceCount,
  DiceExpressionText,
  DIE_SIZE_MAX,
  DIE_SIZE_MIN,
  DieFace,
  DieSize,
  EXPRESSION_LENGTH_MAX,
  FLAT_VALUE_MAX,
  FlatValue,
  RollTotal,
  TERM_COUNT_MAX,
  TextPosition,
} from './units';

export { default as diceMessages } from './i18n/en.json';

export { diceMessageLoaders } from './message-loaders';
