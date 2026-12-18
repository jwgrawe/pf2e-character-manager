import { ChoiceValue } from '@pioneer/rules/rule-elements';
import { ContentId, Level, PackId, RichText, SlotKey, Slug, uniqueItems } from '@pioneer/rules/sdk';
import { UserId } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { CURRENT_SCHEMA_VERSION, StoredCharacterDocument, upgradeDocument } from './character-document-upgrades';
import { CharacterId, CharacterLevel, CharacterName } from './character-fields';
import { PortraitStamp } from './character-portrait-image';
import { CraftingProject } from './crafting-fields';
import { CUSTOM_EFFECTS_MAX, CustomEffectSchema } from './custom-effect-schema';
import { CUSTOM_LANGUAGES_MAX, LanguageName } from './custom-language';
import { LoreName } from './custom-lore';
import { FormulaEntry, FORMULAS_MAX } from './formula-book-fields';
import { EMPTY_INVENTORY, InventorySchema } from './inventory';
import { OVERRIDES_MAX, OverrideSchema } from './override-schema';
import { PickOverridesSchema } from './pick-overrides';
import { FRESH_PLAY, PlayStateSchema } from './play-state';
import { RetrainingProject } from './retraining-fields';
import { SpellbooksSchema } from './spellbooks';
import { StorageSchema } from './storage-locations';

/** The most permanent boons a build lists. */
export const BOONS_MAX = 100;

/** The most uncommon and rare spells a build lists access to. */
export const SPELL_ACCESS_MAX = 500;

/** The most imported feats a build keeps with no slot to hold them. */
export const UNPLACED_FEATS_MAX = 100;

/** The most imported languages a build keeps with no slot to hold them. */
export const UNPLACED_LANGUAGES_MAX = 100;

/** The most rituals a build lists as known. */
export const RITUALS_MAX = 200;

/** The most class features a build lists as carried over from an import. */
export const CLASS_FEATURES_MAX = 500;

/** The most imported spells a build keeps with no slot to hold them. */
export const UNPLACED_SPELLS_MAX = 500;

/** A repertoire slot swapped at `level`. */
const RepertoireSwapRecord = z.strictObject({ level: Level, slot: SlotKey });

/**
 * Everything the player picked. Selections are kept for slots the character doesn't have (character-model.md).
 * `spellAccess` lists the uncommon and rare spells the character may prepare, each once (#478). `unplacedFeats` lists
 * the feats an import found that no slot offers, each once: kept so the character carries them, flagged as breaking
 * a rule until a pick of one in a slot, or the player, takes it off the list. `unplacedHeritage` and `unplacedLanguages`
 * keep, the same way, the heritage the ancestry does not offer and the languages no slot has room for. `rituals`
 * lists the rituals the character knows, each once (#1556 feat(interop): carry Pathbuilder rituals onto the character).
 */
export const BuildSchema = z.strictObject({
  choices: z.record(SlotKey, ChoiceValue).default({}),
  spellAccess: z.array(ContentId).max(SPELL_ACCESS_MAX).readonly().check(uniqueItems).default([]),
  unplacedFeats: z.array(ContentId).max(UNPLACED_FEATS_MAX).readonly().check(uniqueItems).default([]),
  unplacedHeritage: ContentId.optional(),
  unplacedLanguages: z.array(ContentId).max(UNPLACED_LANGUAGES_MAX).readonly().check(uniqueItems).default([]),
  /** The languages an import named that no loaded content defines, kept by name (#1595). */
  customLanguages: z.array(LanguageName).max(CUSTOM_LANGUAGES_MAX).readonly().check(uniqueItems).default([]),
  rituals: z.array(ContentId).max(RITUALS_MAX).readonly().check(uniqueItems).default([]),
  /** The class features an import matched, each once, kept beside the ones the class grants (#1593). */
  classFeatures: z.array(ContentId).max(CLASS_FEATURES_MAX).readonly().check(uniqueItems).default([]),
  /** The deity an import named that matched loaded content (#1593). */
  deity: ContentId.optional(),
  /** The imported spells no slot took, kept and flagged as breaking a rule until a slot pick is one or the player dismisses it (#1593). */
  unplacedSpells: z.array(ContentId).max(UNPLACED_SPELLS_MAX).readonly().check(uniqueItems).default([]),
  /** The custom Lores the player named, by topic: `lore:sailing` picks read their name here (#572). */
  lores: z.record(Slug, LoreName).default({}),
  /** The repertoire slot swapped at each level, one a level-up (#594). */
  repertoireSwaps: z.array(RepertoireSwapRecord).readonly().default([]),
  /** The one retraining under way: the pick in a slot, and the one it becomes once the days are worked. */
  retraining: RetrainingProject.optional(),
  /** The one crafting project under way: the item, its materials and the days worked (#2389). */
  crafting: CraftingProject.optional(),
  /** The formulas the character knows, archived ones too: what the sheet lists as craftable (#2388). */
  formulas: z.array(FormulaEntry).max(FORMULAS_MAX).readonly().default([]),
  /** The permanent boons (`effect` entries) the character carries; their rules are in play for good (#1619). */
  boons: z.array(ContentId).max(BOONS_MAX).readonly().default([]),
  /** The spellbooks the player keeps, by spellcasting entry; an entry with none prepares from its whole list (ADR 0013). */
  spellbooks: SpellbooksSchema.default({}),
  /** The picks made anyway, past what the rules allow, by slot, each with the player's note (ADR 0018). */
  pickOverrides: PickOverridesSchema.default({}),
});

export type Build = z.infer<typeof BuildSchema>;

/**
 * A character as the player's inputs to the engine, at the current schema version. Nothing derived is stored:
 * attribute modifiers, totals and proficiencies are worked out from these on every read.
 */
export const CharacterDocumentSchema = z.strictObject({
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  id: CharacterId,
  ownerId: UserId,
  name: CharacterName,
  level: CharacterLevel,
  /** Content the character draws on; campaign packs take precedence. */
  packs: z.array(PackId).readonly().default([]),
  build: BuildSchema.default({
    choices: {},
    spellAccess: [],
    unplacedFeats: [],
    unplacedLanguages: [],
    customLanguages: [],
    rituals: [],
    classFeatures: [],
    unplacedSpells: [],
    lores: {},
    repertoireSwaps: [],
    boons: [],
    formulas: [],
    spellbooks: {},
    pickOverrides: {},
  }),
  inventory: InventorySchema.default(EMPTY_INVENTORY),
  /** Places the character keeps things without carrying them, each with its own items and coins (ADR 0013). */
  storage: StorageSchema.default([]),
  /** Stored apart, in `character_play` (ADR-0022); a build save never writes it. */
  play: PlayStateSchema.default(FRESH_PLAY),
  /** What was set by hand on a statistic, removed ones kept (#1127); only the active ones compile to rule elements. */
  overrides: z.array(OverrideSchema).max(OVERRIDES_MAX).readonly().default([]),
  /** Named bundles of adjust lines the owner switches on and off, removed ones kept (#1132); only the switched-on ones compile. */
  customEffects: z.array(CustomEffectSchema).max(CUSTOM_EFFECTS_MAX).readonly().default([]),
  notes: RichText.default([]),
  /** When the portrait in the sheet's character circle was uploaded; the images are stored apart. Absent for none. */
  portrait: PortraitStamp.optional(),
  /** What the character looks like, shown on the Exploration tab (#500). */
  appearance: RichText.default([]),
  /** How the character acts and what they care about, shown on the Exploration tab (#500). */
  personality: RichText.default([]),
});

export type CharacterDocument = z.infer<typeof CharacterDocumentSchema>;

/**
 * A stored document that isn't a valid one of any known version. The fault is the server's data, not the request,
 * so it is a plain `Error` (a logged 500), never a `ZodError` (a 422 that would list the document's paths).
 */
export class CorruptCharacterDocumentError extends Error {
  public override readonly name = 'CorruptCharacterDocumentError';

  public constructor(cause: z.ZodError) {
    super(`Stored character document is invalid: ${z.prettifyError(cause)}`, { cause });
  }
}

/**
 * Reads a stored document of any known schema version, upgrading it to the current one first. Throws
 * `CorruptCharacterDocumentError` when it isn't a valid document, `UnsupportedSchemaVersionError` when it is newer
 * than this code.
 */
export function decodeCharacterDocument(stored: unknown): CharacterDocument {
  const versioned = StoredCharacterDocument.safeParse(stored);

  if (!versioned.success) {
    throw new CorruptCharacterDocumentError(versioned.error);
  }

  const document = CharacterDocumentSchema.safeParse(upgradeDocument(versioned.data));

  if (!document.success) {
    throw new CorruptCharacterDocumentError(document.error);
  }

  return document.data;
}
