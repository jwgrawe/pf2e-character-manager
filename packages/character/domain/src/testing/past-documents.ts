import { CharacterSchemaVersion } from '../character-document-upgrades';

/** Version 1, before the inventory held anything (#471): `inventory` was an empty object. */
const VERSION_1 = {
  schemaVersion: 1,
  id: '0b6c8f5e-1c1a-4f7e-9a39-6e1b1d1b5c11',
  ownerId: '00000000-0000-4000-8000-00000000de02',
  name: 'Valeros',
  level: 3,
  packs: [],
  build: { choices: { ancestry: '9d2d1f0a-6a4f-5b8e-9a39-6e1b1d1b5c11' }, boons: [] },
  inventory: {},
  play: {},
  overrides: [],
  notes: [],
};

/** Version 2, before items were worn, held or invested (#472): an item had no `carry` or `invested`. */
const VERSION_2 = {
  ...VERSION_1,
  schemaVersion: 2,
  inventory: {
    items: [
      {
        id: '5f0e8a43-2d71-4c3e-9b6a-0d3c1e7f2a10',
        item: '3c9a6b1e-7d24-5f80-8e1b-4a2c6d9f0b37',
        quantity: 1,
      },
      {
        id: '8b1d4c62-9e05-4a7f-b3c8-1f6e2a0d5c94',
        item: '6e2f8d3a-1b47-5c90-9a6e-7d3b0c4f1e28',
        quantity: 50,
        container: '5f0e8a43-2d71-4c3e-9b6a-0d3c1e7f2a10',
        name: 'Fletched by Kyra',
      },
    ],
    coins: { pp: 0, gp: 15, sp: 3, cp: 0 },
  },
};

/** Version 3, before a build listed spell access (#478): `build` had no `spellAccess`. */
const VERSION_3 = {
  ...VERSION_2,
  schemaVersion: 3,
  inventory: {
    ...VERSION_2.inventory,
    items: VERSION_2.inventory.items.map((item, index) =>
      index === 0
        ? { ...item, carry: { state: 'held', hands: 1 }, invested: true }
        : { ...item, carry: { state: 'stowed' } },
    ),
  },
};

/** Version 4, before Hit Points in play (#343): `play` was empty. */
const VERSION_4 = {
  ...VERSION_3,
  schemaVersion: 4,
  build: { ...VERSION_3.build, spellAccess: [] },
  play: {},
};

/** Version 5, before a character had an appearance or a personality (#500): the document had neither field. */
const VERSION_5 = {
  ...VERSION_4,
  schemaVersion: 5,
};

/** Version 6, before a second class (#705): `build.choices` held no `second-class` pick. */
const VERSION_6 = {
  ...VERSION_5,
  schemaVersion: 6,
};

/** Version 7, before repertoire swaps (#594): `build` had no `repertoireSwaps`. */
const VERSION_7 = {
  ...VERSION_6,
  schemaVersion: 7,
};

/** Version 8, before inventory lines had an origin (#921): no line had an `origin`, so every line is the player's. */
const VERSION_8 = {
  ...VERSION_7,
  schemaVersion: 8,
};

/** Version 9, before inventory lines could be a key item's (#924): no line had a `keyItem`. */
const VERSION_9 = {
  ...VERSION_8,
  schemaVersion: 9,
};

/** Version 10, before a build kept the feats an import found no slot for: `build` had no `unplacedFeats`. */
const VERSION_10 = {
  ...VERSION_9,
  schemaVersion: 10,
};

/** Version 11, before a build kept the heritage and languages an import found no slot for. */
const VERSION_11 = {
  ...VERSION_10,
  schemaVersion: 11,
};

/** Version 12, before play kept how long the character has been in each environment. */
const VERSION_12 = {
  ...VERSION_11,
  schemaVersion: 12,
};

/** Version 13, before overrides were kept: `overrides` was always empty. */
const VERSION_13 = {
  ...VERSION_12,
  schemaVersion: 13,
};

/** Version 14, before an override recorded whether its author was the player or the GM: it has no `byRole`. */
const VERSION_14 = {
  ...VERSION_13,
  schemaVersion: 14,
  overrides: [
    {
      id: '00000000-0000-4000-8000-00000000ff01',
      target: 'perception',
      mode: 'adjust',
      value: 2,
      type: 'item',
      reason: 'Goggles',
      by: '00000000-0000-4000-8000-00000000de01',
      at: '2026-10-30T10:00:00.000Z',
      revisions: [
        {
          by: '00000000-0000-4000-8000-00000000de01',
          at: '2026-10-29T10:00:00.000Z',
          value: 1,
          type: 'item',
          reason: 'First guess',
        },
      ],
    },
  ],
};

/** Version 15, before a build named its custom Lores: `build` had no `lores`. */
const VERSION_15 = {
  ...VERSION_14,
  schemaVersion: 15,
  overrides: VERSION_14.overrides.map((override) => ({ ...override, byRole: 'player' })),
};

/** Version 16, before a build listed the rituals it knows: `build` had no `rituals`. */
const VERSION_16 = {
  ...VERSION_15,
  schemaVersion: 16,
};

/** Version 17 knew rituals; it has no custom effects. */
const VERSION_17 = { ...VERSION_16, schemaVersion: 17 };

/** Version 18, before an inventory kept custom items: `inventory` had no `customItems`. */
const VERSION_18 = {
  ...VERSION_17,
  schemaVersion: 18,
};

/** Version 19, before a build kept custom languages: `build` had no `customLanguages`. */
const VERSION_19 = { ...VERSION_18, schemaVersion: 19 };

/** Version 20, before a property rune kept a choice: an etched property rune was a bare content id. */
const VERSION_20 = {
  ...VERSION_19,
  schemaVersion: 20,
  inventory: {
    items: [
      {
        id: '7d2a6c1e-3b54-4f0a-8a55-2f6f0a1d9e01',
        item: '0b6c8f5e-1c1a-4f7e-9a39-6e1b1d1b5c12',
        quantity: 1,
        runes: { property: ['0b6c8f5e-1c1a-4f7e-9a39-6e1b1d1b5c13'] },
      },
    ],
  },
};

/** Version 21, before a build kept an import's class features, deity and unplaced spells: a property rune already held its choice. */
const VERSION_21 = {
  ...VERSION_20,
  schemaVersion: 21,
  inventory: {
    items: VERSION_20.inventory.items.map((line) => ({
      ...line,
      runes: { property: line.runes.property.map((rune) => ({ rune })) },
    })),
  },
};

/** Version 22, before the coin ledger (#512): the purse held coins and nothing recorded how they came. */
const VERSION_22 = {
  ...VERSION_21,
  schemaVersion: 22,
  inventory: { ...VERSION_21.inventory, coins: { gp: 3, cp: 5 } },
};

/** Version 23, before retraining (#515): the build had no `retraining` project. */
const VERSION_23 = {
  ...VERSION_22,
  schemaVersion: 23,
  inventory: { ...VERSION_22.inventory, ledger: [] },
};

/** Version 24, before a character had a portrait (#1528): the document had no `portrait`. */
const VERSION_24 = {
  ...VERSION_23,
  schemaVersion: 24,
};

/** Version 25, before a build carried permanent boons: every boon was a tuple of nothing. */
const VERSION_25 = {
  ...VERSION_24,
  schemaVersion: 25,
};

/** Version 26, before the formula book (#2388): the build had no `formulas`. */
const VERSION_26 = {
  ...VERSION_25,
  schemaVersion: 26,
};

/** Version 27, before crafting projects (#2389): the build had no `crafting`. */
const VERSION_27 = {
  ...VERSION_26,
  schemaVersion: 27,
};

/** Version 28, before batch crafting (#2888): a crafting project had no `quantity`. */
const VERSION_28 = {
  ...VERSION_27,
  schemaVersion: 28,
};

/** Version 29, before the portrait was stored apart (#2774): the document held it inline, as base64. */
const VERSION_29 = {
  ...VERSION_28,
  schemaVersion: 29,
  portrait: 'iVBORw0KGgo=',
};

/** Version 30, before storage locations (ADR 0013): the document had no `storage`. */
const { portrait: _inlinePortrait, ...VERSION_29_WITHOUT_PORTRAIT } = VERSION_29;

const VERSION_30 = {
  ...VERSION_29_WITHOUT_PORTRAIT,
  schemaVersion: 30,
};

/** Version 31, before prepared casts were recorded (ADR 0013): `play` had no `expended`. */
const VERSION_31 = {
  ...VERSION_30,
  schemaVersion: 31,
  storage: [],
};

/** Version 32, before spellbooks were tracked (ADR 0013): `build` had no `spellbooks`. */
const VERSION_32 = {
  ...VERSION_31,
  schemaVersion: 32,
  play: { ...VERSION_31.play, expended: [] },
};

/** Version 33, before pick overrides were recorded (ADR 0018): `build` had no `pickOverrides`. */
const VERSION_33 = {
  ...VERSION_32,
  schemaVersion: 33,
  build: { ...VERSION_32.build, spellbooks: {} },
};

/**
 * One stored document of every past schema version, in the shape that version wrote. A new upgrade step adds the
 * shape it upgrades from; `character-document.test.ts` fails until it does.
 */
export const PAST_DOCUMENTS: ReadonlyMap<CharacterSchemaVersion, unknown> = new Map<CharacterSchemaVersion, unknown>([
  [CharacterSchemaVersion.parse(1), VERSION_1],
  [CharacterSchemaVersion.parse(2), VERSION_2],
  [CharacterSchemaVersion.parse(VERSION_3.schemaVersion), VERSION_3],
  [CharacterSchemaVersion.parse(VERSION_4.schemaVersion), VERSION_4],
  [CharacterSchemaVersion.parse(VERSION_5.schemaVersion), VERSION_5],
  [CharacterSchemaVersion.parse(VERSION_6.schemaVersion), VERSION_6],
  [CharacterSchemaVersion.parse(VERSION_7.schemaVersion), VERSION_7],
  [CharacterSchemaVersion.parse(VERSION_8.schemaVersion), VERSION_8],
  [CharacterSchemaVersion.parse(VERSION_9.schemaVersion), VERSION_9],
  [CharacterSchemaVersion.parse(VERSION_10.schemaVersion), VERSION_10],
  [CharacterSchemaVersion.parse(VERSION_11.schemaVersion), VERSION_11],
  [CharacterSchemaVersion.parse(VERSION_12.schemaVersion), VERSION_12],
  [CharacterSchemaVersion.parse(VERSION_13.schemaVersion), VERSION_13],
  [CharacterSchemaVersion.parse(VERSION_14.schemaVersion), VERSION_14],
  [CharacterSchemaVersion.parse(VERSION_15.schemaVersion), VERSION_15],
  [CharacterSchemaVersion.parse(VERSION_16.schemaVersion), VERSION_16],
  [CharacterSchemaVersion.parse(VERSION_17.schemaVersion), VERSION_17],
  [CharacterSchemaVersion.parse(VERSION_18.schemaVersion), VERSION_18],
  [CharacterSchemaVersion.parse(VERSION_19.schemaVersion), VERSION_19],
  [CharacterSchemaVersion.parse(VERSION_20.schemaVersion), VERSION_20],
  [CharacterSchemaVersion.parse(VERSION_21.schemaVersion), VERSION_21],
  [CharacterSchemaVersion.parse(VERSION_22.schemaVersion), VERSION_22],
  [CharacterSchemaVersion.parse(VERSION_23.schemaVersion), VERSION_23],
  [CharacterSchemaVersion.parse(VERSION_24.schemaVersion), VERSION_24],
  [CharacterSchemaVersion.parse(VERSION_25.schemaVersion), VERSION_25],
  [CharacterSchemaVersion.parse(VERSION_26.schemaVersion), VERSION_26],
  [CharacterSchemaVersion.parse(VERSION_27.schemaVersion), VERSION_27],
  [CharacterSchemaVersion.parse(VERSION_28.schemaVersion), VERSION_28],
  [CharacterSchemaVersion.parse(VERSION_29.schemaVersion), VERSION_29],
  [CharacterSchemaVersion.parse(VERSION_30.schemaVersion), VERSION_30],
  [CharacterSchemaVersion.parse(VERSION_31.schemaVersion), VERSION_31],
  [CharacterSchemaVersion.parse(VERSION_32.schemaVersion), VERSION_32],
  [CharacterSchemaVersion.parse(VERSION_33.schemaVersion), VERSION_33],
]);
