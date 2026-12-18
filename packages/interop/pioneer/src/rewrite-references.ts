import * as z from 'zod';

/** A value in a stored character document: what JSON holds, plus the absent fields an encoded document can leave. */
export type Stored = string | number | boolean | null | undefined | ReadonlyArray<Stored> | Fields;

export interface Fields {
  readonly [field: string]: Stored;
}

const StoredSchema: z.ZodType<Stored> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.undefined(),
    z.array(StoredSchema).readonly(),
    z.record(z.string(), StoredSchema),
  ]),
);

/** The fields of a stored character document, checked to hold nothing but data: what an encoded document is. */
export const FieldsSchema = z.record(z.string(), StoredSchema);

/** Replaces the value at a place a character names a content entry: an id for a reference, or the reverse. */
export type RewriteReference = (value: Stored) => Stored;

const REF_NODE = 'ref';
const RICH_TEXT_FIELDS: ReadonlyArray<string> = ['notes', 'appearance', 'personality'];

export function isFields(value: Stored): value is Fields {
  return value instanceof Object && !Array.isArray(value);
}

export function isList(value: Stored): value is ReadonlyArray<Stored> {
  return Array.isArray(value);
}

/** `value` with `change` applied to its `key` field; anything that isn't an object holding it is left as it is. */
function changeField(value: Stored, key: string, change: (field: Stored) => Stored): Stored {
  return isFields(value) && key in value ? { ...value, [key]: change(value[key]) } : value;
}

function changeEach(value: Stored, change: (item: Stored) => Stored): Stored {
  return isList(value) ? value.map((item) => change(item)) : value;
}

function changeValues(value: Stored, change: (item: Stored) => Stored): Stored {
  return isFields(value) ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, change(item)])) : value;
}

/** Rich text nests blocks in blocks, so every `ref` node is found by walking all of it. */
function changeRichText(value: Stored, rewrite: RewriteReference): Stored {
  if (isList(value)) {
    return value.map((item) => changeRichText(item, rewrite));
  }

  if (!isFields(value)) {
    return value;
  }

  if (value['type'] === REF_NODE) {
    return changeField(value, 'id', rewrite);
  }

  return changeValues(value, (item) => changeRichText(item, rewrite));
}

function changeBuild(build: Stored, rewrite: RewriteReference): Stored {
  const withAccess = changeField(
    changeField(build, 'choices', (choices) => changeValues(choices, rewrite)),
    'spellAccess',
    (access) => changeEach(access, rewrite),
  );

  // A spellbook lists spells by entry (ADR 0013).
  const withBooks = changeField(withAccess, 'spellbooks', (books) => changeValues(books, (spells) => changeEach(spells, rewrite)));

  // A pick made anyway names the pick it was made for, like the choice itself (ADR 0018).
  return changeField(withBooks, 'pickOverrides', (overrides) =>
    changeValues(overrides, (record) => changeField(record, 'selection', rewrite)),
  );
}

function changeItem(item: Stored, rewrite: RewriteReference): Stored {
  return changeField(changeField(item, 'item', rewrite), 'runes', (runes) =>
    changeField(runes, 'property', (property) => changeEach(property, rewrite)),
  );
}

function changeNotes(document: Stored, rewrite: RewriteReference): Stored {
  let result = document;

  for (const key of RICH_TEXT_FIELDS) {
    result = changeField(result, key, (text) => changeRichText(text, rewrite));
  }

  return result;
}

/**
 * A stored character document with `rewrite` applied at every place it names a content entry: choices, spell access,
 * spellbooks, inventory items and their property runes (carried and in storage locations), conditions, and the entry links inside notes, appearance and
 * personality. The one list of those places, so export and read cannot disagree on it. Anything of another shape is
 * left for the schema to refuse.
 */
export function rewriteReferences(document: Fields, rewrite: RewriteReference): Fields {
  const withBuild = changeField(document, 'build', (build) => changeBuild(build, rewrite));

  const changeInventory = (inventory: Stored): Stored =>
    changeField(inventory, 'items', (items) => changeEach(items, (item) => changeItem(item, rewrite)));

  const withCarried = changeField(withBuild, 'inventory', changeInventory);

  // Storage locations hold inventories of their own (ADR 0013).
  const withInventory = changeField(withCarried, 'storage', (storage) =>
    changeEach(storage, (location) => changeField(location, 'inventory', changeInventory)),
  );

  const withPlay = changeField(withInventory, 'play', (play) =>
    changeField(play, 'conditions', (conditions) =>
      changeEach(conditions, (condition) => changeField(condition, 'condition', rewrite)),
    ),
  );

  const result = changeNotes(withPlay, rewrite);

  return isFields(result) ? result : document;
}
