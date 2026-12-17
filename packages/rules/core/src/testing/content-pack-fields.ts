import type { ConditionEnding, ConditionValues } from '../condition';
import type { PredicateTableJson } from '../predicate-table';
import type { RichText } from '../rich-text';
import type { JsonObject, JsonValue } from './json-value';

/** A deity's `data` as tests give it: any field left out is empty, and the category is `deity`. */
export type DeityFields = Partial<
  Record<'domains' | 'font' | 'attributes' | 'skills' | 'weapons' | 'spells' | 'anathema', JsonValue>
> & {
  readonly category?: string;
  readonly sanctification?: JsonObject;
  readonly description?: ReadonlyArray<JsonObject>;
};

/** An item's kind `data`, with the traits (`invested`) and rule elements as JSON a magic item has. */
export interface MagicItemFields {
  readonly data: JsonObject;
  readonly traits?: ReadonlyArray<string>;
  readonly rules?: ReadonlyArray<JsonObject>;
  /** Its item level, 0 when left out. */
  readonly level?: number;
}

/** What a test condition has beyond its rule elements. */
export interface ConditionFields {
  /** Whether it carries a value (Clumsy 1). */
  readonly valued?: boolean;
  /** How it recovers, by trigger (Fatigued is removed by Rest). */
  readonly recovery?: ReadonlyArray<ConditionEnding>;
  /** What each value means (Dying's stages, Clumsy's formula). */
  readonly values?: ConditionValues;
}

/** What a test action has beyond its cost. */
export interface ActionFields {
  /** The rule elements it carries, as JSON; none when absent. */
  readonly rules?: ReadonlyArray<JsonObject>;
  /** Marks it a familiar or master ability, with what it needs, as JSON. */
  readonly familiarAbility?: JsonObject;
  /** How often it can be used, as JSON: `{ max, per }`. */
  readonly frequency?: JsonObject;
  /** The effects using it can put on the user: ids, or ids with the predicate that offers them. */
  readonly effects?: ReadonlyArray<string | { readonly effect: string; readonly predicate: PredicateTableJson }>;
}

/** What a test spell has: its rank and traditions, and its traits (`cantrip`, `focus`) and rarity. */
export interface SpellFields {
  readonly rank: number;
  readonly traditions: ReadonlyArray<string>;
  readonly traits?: ReadonlyArray<string>;
  readonly rarity?: string;
  /** How long it lasts, as the content writes it. */
  readonly duration?: JsonObject;
  /** Whether ending it takes the Dismiss action. */
  readonly dismiss?: true;
  /** What ending it early needs, when it is not the Dismiss action. */
  readonly dismissNote?: RichText;
  /** The effects casting it can put on the caster: ids, or ids with the predicate that offers them. */
  readonly effects?: ReadonlyArray<string | { readonly effect: string; readonly predicate: PredicateTableJson }>;
  /** Whether casting it changes the form the caster is in. */
  readonly shiftsForm?: true;
}

/** What a test class has beyond its key attribute. */
export interface ClassFields {
  readonly hitPoints?: number;
  readonly rules?: ReadonlyArray<JsonObject>;
  readonly roles?: ReadonlyArray<string>;
}

/** What a test class feature has. */
export interface ClassFeatureFields {
  readonly tags?: ReadonlyArray<string>;
  readonly rules?: ReadonlyArray<JsonObject>;
  /** Attributes it adds to its class's key attribute options (a rogue's racket). */
  readonly keyAttributeOptions?: ReadonlyArray<string>;
}
