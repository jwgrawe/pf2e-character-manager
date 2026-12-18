/**
 * The builder's view of a character: every choice slot from 1st to 20th level with its status (open, filled, planned,
 * invalid), and what each slot offers. Read from the character domain's slot model (`levelTimeline`,
 * `characterSlots`, `slotCandidates`, `featSlots`), so the builder offers exactly what the engine accepts. Pure:
 * no I/O, plain serialisable data; runs in the engine worker and in tests.
 */
import {
  ANCESTRY_SLOT,
  boostSets,
  characterSlots,
  DEITY_SLOT,
  flawSlots,
  partialBoosts,
  pickOverrideOf,
  usesAlternateBoosts,
  featSlots,
  levelTimeline,
  skillContent,
  slotCandidates,
  slotRefusal,
  spellContent,
  SlotStatus,
  SlotSubjectKind,
} from '@pioneer/character/domain';
import type { CharacterDocument, CharacterSlot, SlotContent } from '@pioneer/character/domain';
import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import { AncestryId, ContentId } from '@pioneer/rules/sdk';

import { englishMessage } from './messages';
import { humanise } from './sheet-view';

/** Which creation step a slot belongs to; the level-up view groups by level instead. */
export type SlotGroup = 'ancestry' | 'heritage' | 'background' | 'class' | 'attributes' | 'skills' | 'feats' | 'spells';

/**
 * Where a slot sits in a level of the Build timeline (ADR 0018), in this fixed order: origins (ancestry, heritage,
 * background, class, deity and their own choices), class features' choices, attribute boosts, feats, skills and
 * languages, spells, then anything else.
 */
export type SlotCategory = 'origins' | 'features' | 'boosts' | 'feats' | 'skills' | 'spells' | 'other';

/** The categories in the order a level lists them. */
export const SLOT_CATEGORIES: ReadonlyArray<SlotCategory> = ['origins', 'features', 'boosts', 'feats', 'skills', 'spells', 'other'];

/** One prerequisite of an option, read against the character: met, not met, or one the engine can't check. */
export interface PrerequisiteCheck {
  readonly text: string;
  readonly status: 'met' | 'unmet' | 'unknown';
}

/** The cost of using a feat or casting a spell, as its glyph shows it. */
export type ActionCost = 'one' | 'two' | 'three' | 'free' | 'reaction' | 'variable' | 'longer';

export interface SlotView {
  readonly key: string;
  readonly status: 'open' | 'filled' | 'planned' | 'invalid' | 'hidden';
  readonly kind: string;
  readonly group: SlotGroup;
  /** What the slot is: "Heritage", "Free boost", "Trained skill", "Gnome feat", "Arcane School", "Rank 1 spell". */
  readonly label: string;
  /** Where it comes from, when the label doesn't say: the feature or feat that asks, its prompt. */
  readonly hint?: string;
  /** The level the slot opens at. */
  readonly level: number;
  readonly selection?: string;
  readonly selectionName?: string;
  /** Why the pick needs re-selection. */
  readonly reason?: string;
  /** Why an open slot offers nothing, and what would fix it (a deity slot in a profile whose books hold no deity). */
  readonly empty?: string;
  /**
   * Whether the slot must be filled for the character to be complete (ADR 0018): origins, boosts, skills, languages,
   * feats and other choices, and the spells a spontaneous caster must know. Prepared spells (chosen each day), voluntary
   * flaws and familiar abilities are not.
   */
  readonly required: boolean;
  /** Where the slot sits in a level of the timeline. */
  readonly category: SlotCategory;
  /** The content entry that asks for this choice (a feat, a class feature, a background), for a `ChoiceSet` slot. */
  readonly entry?: string;
  /** The slot whose pick asks for this one (Assurance's skill under the Assurance pick), when one does. */
  readonly parentKey?: string;
  /** The pick was made anyway, past the rules (ADR 0018), with the player's note. */
  readonly override?: { readonly note?: string };
}

export interface OptionView {
  readonly value: string;
  readonly label: string;
  /** Whether the slot accepts it now. */
  readonly available: boolean;
  /** Why it is not available (prerequisites, already taken…). */
  readonly note?: string;
  readonly level?: number;
  readonly rarity?: string;
  readonly traits?: ReadonlyArray<string>;
  /** The prerequisites as printed, for a feat. */
  readonly prerequisites?: string;
  /** The pack it comes from, and whether that pack is homebrew. */
  readonly source?: string;
  readonly homebrew?: boolean;
  /** A short extra: a spell's rank and traditions, a skill's attribute. */
  readonly detail?: string;
  /** Whether it is the slot's current pick. */
  readonly current?: boolean;
  /**
   * A feat whose prerequisites can't be checked (free text, E24): not offered as available, but the player may pick
   * it once they confirm they meet them. Nothing else stands in its way.
   */
  readonly unchecked?: boolean;
  /** Each printed prerequisite, met, not met or unknown for this character at the slot's level. */
  readonly prerequisiteChecks?: ReadonlyArray<PrerequisiteCheck>;
  /** What using it costs, for a feat that is an action or a spell. */
  readonly actionCost?: ActionCost;
  /** The choices taking it asks for ("Select a skill."), so the player knows what follows. */
  readonly opensChoices?: ReadonlyArray<string>;
  /** The picker tab it falls under beside the slot's own kind: a dedication or another archetype feat. */
  readonly scope?: 'dedication' | 'archetype';
  /** Its rules text, plain and lower-case, so the picker can search it. */
  readonly text?: string;
}

const ATTRIBUTE_NAMES: Readonly<Record<string, string>> = {
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma',
};

const ROOT_GROUPS: Readonly<Record<string, SlotGroup>> = {
  ancestry: 'ancestry',
  heritage: 'heritage',
  background: 'background',
  class: 'class',
};

const BOOST_LABELS: Readonly<Record<string, string>> = {
  ancestry: 'Ancestry boost',
  background: 'Background boost',
  class: 'Key attribute',
  'second-class': 'Second class key attribute',
  free: 'Free boost',
  apex: 'Apex attribute',
};

/** What the builder reads names, kinds and sources from. */
export interface BuildContext {
  readonly registry: ContentRegistry;
  readonly slots: SlotContent;
  readonly names: ReadonlyMap<string, string>;
  /** Pack titles by id, and which packs are homebrew. */
  readonly packs: ReadonlyMap<string, { readonly title: string; readonly homebrew: boolean }>;
  /** The pack each entry id comes from. */
  readonly entryPacks: ReadonlyMap<string, string>;
  /**
   * Why a pack's content may not be picked (the campaign profile doesn't allow it); undefined when it may. A pick from
   * such a pack needs re-selection, and the pack's options are offered as not available.
   */
  readonly disallowed?: (pack: string) => string | undefined;
  /** The campaign profile's name, for messages that say what to change in it. */
  readonly profileName?: string;
}

/** One kind of choice at one level of the timeline, with how many of its slots are in each state. */
export interface LevelChip {
  readonly label: string;
  readonly total: number;
  readonly filled: number;
  readonly open: number;
  readonly invalid: number;
  readonly planned: number;
  /** The picks made, by name. */
  readonly picks: ReadonlyArray<string>;
}

/** A class feature gained at a level: its entry, to open its rules text, and its name. */
export interface FeatureEntry {
  readonly id: string;
  readonly name: string;
}

/** Spell slots a level adds for one spellcasting entry and rank: "+1 rank 3 slot (Wizard)". */
export interface SlotChange {
  readonly entry: string;
  readonly rank: 'cantrip' | number;
  readonly count: number;
}

/** One level of the timeline: its choices by kind, their state, and the class features gained there. */
export interface LevelSummary {
  readonly level: number;
  readonly state: 'done' | 'open' | 'invalid' | 'planned' | 'empty';
  readonly current: boolean;
  readonly chips: ReadonlyArray<LevelChip>;
  readonly features: ReadonlyArray<string>;
  /** The class features gained here, as entries whose rules text can be opened. */
  readonly featureEntries: ReadonlyArray<FeatureEntry>;
  /** The spell slots the level adds, by entry and rank. */
  readonly slotChanges: ReadonlyArray<SlotChange>;
  /** Required slots left open here (at or below the character's level), and picks needing re-selection. */
  readonly requiredOpen: number;
  /** Picks planned here, above the character's level. */
  readonly planned: number;
}

/** The pack each entry of `registry` comes from, by entry id. */
export function entryPackIndex(registry: ContentRegistry): Map<string, string> {
  const index = new Map<string, string>();

  for (const pack of registry.packs) {
    for (const entry of pack.otherEntries) {
      index.set(String(entry.id), String(pack.id));
    }
  }

  // A pack's ancestries are definitions without ids; the registry's entries carry both.
  for (const ancestry of registry.ancestries()) {
    index.set(String(ancestry.id), String(ancestry.pack.id));
  }

  return index;
}

/** The kind of the content entry `id` names, if loaded. */
function entryKind(context: BuildContext, id: string): string | undefined {
  const parsed = ContentId.safeParse(id);

  return parsed.success ? context.slots.lookup.entry(parsed.data)?.kind : undefined;
}

function featKeys(document: CharacterDocument, content: SlotContent): ReadonlySet<string> {
  return new Set(featSlots(document, content).map((slot) => String(slot.key)));
}

function choiceGroup(context: BuildContext, entry: string, isFeat: boolean): SlotGroup {
  if (isFeat) {
    return 'feats';
  }

  switch (entryKind(context, entry)) {
    case 'ancestry':
    case 'heritage':
    case 'ancestry-feature':
      return 'heritage';
    case 'background':
      return 'background';
    case 'class':
    case 'class-feature':
    case 'deity':
      return 'class';
    default:
      return 'feats';
  }
}

/** A pick's display name: an entry, spell, skill, attribute or listed option. */
export function pickName(context: BuildContext, value: string): string {
  return (
    context.names.get(value) ??
    (spellContent(context.registry).spell(value as never)?.name as string | undefined) ??
    ATTRIBUTE_NAMES[value] ??
    humanise(value.replace(/^skill:/u, ''))
  );
}

/** A slot view before its place in the timeline is known. */
type BaseSlotView = Omit<SlotView, 'required' | 'category'>;

/** Whether a slot must be filled, by its kind (ADR 0018). */
function isRequired(view: BaseSlotView, subject: CharacterSlot | undefined): boolean {
  switch (view.kind) {
    case 'root':
    case 'boost':
    case 'skill':
    case 'language':
    case 'choice':
    case 'signature':
    case 'familiar-spell':
      return true;
    case 'spell':
      // A spontaneous caster's repertoire is chosen once; prepared slots are chosen each day, and a granted spell is
      // filled by its feature.
      return view.key.startsWith('repertoire:') && !(subject !== undefined && 'subject' in subject && subject.subject.kind === SlotSubjectKind.Spell && subject.subject.granted === true);
    default:
      return false;
  }
}

/** The category a slot sits in before its parent is known: a choice's by the kind of entry that asks for it. */
function baseCategory(view: BaseSlotView, context: BuildContext): SlotCategory {
  switch (view.kind) {
    case 'root':
      return 'origins';
    case 'boost':
    case 'flaw':
    case 'alternate-boosts':
      return 'boosts';
    case 'skill':
    case 'language':
      return 'skills';
    case 'spell':
    case 'signature':
    case 'familiar-spell':
      return 'spells';
    case 'choice': {
      switch (view.entry === undefined ? undefined : entryKind(context, view.entry)) {
        case 'ancestry':
        case 'heritage':
        case 'background':
        case 'ancestry-feature':
          return 'origins';
        case 'class':
        case 'class-feature':
        case 'deity':
          return 'features';
        case 'feat':
          return view.group === 'feats' && view.label.endsWith(' feat') ? 'feats' : 'other';
        default:
          return view.group === 'feats' ? 'feats' : 'other';
      }
    }
    default:
      return 'other';
  }
}

/** One slot as the builder shows it, at `level` (where it opens). */
export function slotView(slot: CharacterSlot, level: number, context: BuildContext, feats: ReadonlySet<string>): SlotView {
  const base = baseSlotView(slot, level, context, feats);
  const required = isRequired(base, slot);
  // A feat slot's own entry (a class, the general feat progression) is not a parent; its category is feats.
  const category = feats.has(base.key) ? 'feats' : baseCategory(base, context);

  return { ...base, required, category };
}

function baseSlotView(slot: CharacterSlot, level: number, context: BuildContext, feats: ReadonlySet<string>): BaseSlotView {
  const key = String(slot.key);
  const selection = 'selection' in slot && slot.selection !== undefined ? String(slot.selection) : undefined;
  const selectionName =
    'selectionName' in slot && slot.selectionName !== undefined
      ? String(slot.selectionName)
      : selection === undefined
        ? undefined
        : pickName(context, selection);
  const picked = {
    ...(selection === undefined ? {} : { selection }),
    ...(selectionName === undefined ? {} : { selectionName }),
    ...(slot.status === SlotStatus.Invalid ? { reason: englishMessage(slot.reason) } : {}),
  };

  if (slot.status === SlotStatus.Hidden) {
    return { key, status: 'hidden', kind: 'hidden', group: 'feats', label: 'Kept pick', hint: 'for a slot the character no longer has', level, ...picked };
  }

  const { subject } = slot;
  const base = { key, status: slot.status, kind: subject.kind, level, ...picked };

  switch (subject.kind) {
    case SlotSubjectKind.Root:
      return { ...base, group: ROOT_GROUPS[subject.content] ?? 'class', label: humanise(String(subject.content)) };
    case SlotSubjectKind.Boost:
      return { ...base, group: 'attributes', label: BOOST_LABELS[subject.source] ?? `${humanise(subject.source)} boost` };
    case SlotSubjectKind.Flaw:
      return { ...base, group: 'attributes', label: 'Voluntary flaw' };
    case SlotSubjectKind.AlternateBoosts:
      return { ...base, group: 'attributes', label: 'Alternate ancestry boosts' };
    case SlotSubjectKind.Skill:
      return { ...base, group: 'skills', label: subject.source === 'training' ? 'Trained skill' : 'Skill increase' };
    case SlotSubjectKind.Language:
      return {
        ...base,
        group: 'skills',
        label: 'Language',
        ...(subject.entryName === undefined ? {} : { hint: String(subject.entryName) }),
      };
    case SlotSubjectKind.Choice: {
      const isFeat = feats.has(key);
      const entryName = subject.entryName === undefined ? undefined : String(subject.entryName);
      const prompt = subject.prompt === undefined ? undefined : String(subject.prompt);
      const label = isFeat ? (prompt ?? `${entryName ?? ''} feat`) : (entryName ?? prompt ?? 'Choice');
      const hint = isFeat ? undefined : prompt;

      return {
        ...base,
        group: choiceGroup(context, String(subject.entry), isFeat),
        label,
        ...(hint === undefined || hint === label ? {} : { hint }),
        entry: String(subject.entry),
      };
    }
    case SlotSubjectKind.Spell:
      return {
        ...base,
        group: 'spells',
        label: subject.rank === 'cantrip' ? 'Cantrip' : `Rank ${subject.rank} spell`,
        hint: `${humanise(String(subject.entry))}${subject.pool === undefined ? '' : ` (${humanise(String(subject.pool))})`}${subject.granted === true ? ', granted' : ''}`,
      };
    case SlotSubjectKind.Signature:
      return { ...base, group: 'spells', label: `Signature spell (rank ${subject.rank})`, hint: humanise(String(subject.entry)) };
    case SlotSubjectKind.FamiliarSpell:
      return { ...base, group: 'spells', label: 'Familiar spell', hint: humanise(String(subject.entry)) };
    case SlotSubjectKind.FamiliarAbility:
      return { ...base, group: 'feats', label: 'Familiar ability' };
  }
}

/** A filled or planned slot whose pick comes from a pack the profile doesn't allow, as needing re-selection. */
function withProfileCheck(slot: SlotView, context: BuildContext): SlotView {
  if (context.disallowed === undefined || slot.selection === undefined || (slot.status !== 'filled' && slot.status !== 'planned')) {
    return slot;
  }

  const pack = context.entryPacks.get(slot.selection);
  const reason = pack === undefined ? undefined : context.disallowed(pack);

  return reason === undefined ? slot : { ...slot, status: 'invalid', reason };
}

/**
 * Whether the character's deity slot is open with no deity it may take: the loaded books and homebrew hold none, or
 * only ones the profile doesn't allow. The slot is listed open only for a character that needs a deity (a cleric, a
 * champion), so this is a dead end the player must be told how to leave.
 */
export function deitySlotEmpty(document: CharacterDocument, context: Pick<BuildContext, 'slots' | 'entryPacks' | 'disallowed'>): boolean {
  const slot = characterSlots(document, context.slots).find((each) => each.key === DEITY_SLOT && each.status === SlotStatus.Open);

  if (slot === undefined) {
    return false;
  }

  return !slotCandidates(document, context.slots, slot).some((value) => {
    const pack = context.entryPacks.get(String(value));

    return pack === undefined || context.disallowed?.(pack) === undefined;
  });
}

/** What the empty deity slot says: why nothing is offered, and where to fix it. */
export function emptyDeityMessage(profileName: string | undefined): string {
  const profile = profileName === undefined ? "this character's books" : `the books of the profile "${profileName}"`;

  return `No deity to pick: ${profile} hold none. Add Player Core or Divine Mysteries, or a homebrew pack with a deity, in Profiles`;
}

/** Every slot from 1st to 20th level, each at the level it opens, and the picks kept for slots the character lost. */
export function buildSlots(document: CharacterDocument, context: BuildContext): { slots: Array<SlotView>; hidden: Array<SlotView> } {
  const feats = featKeys(document, context.slots);
  const noDeity = deitySlotEmpty(document, context);
  const slots = levelTimeline(document, context.slots).flatMap((row) =>
    row.slots.map((slot) => {
      const view = withProfileCheck(slotView(slot, Number(row.level), context, feats), context);

      return noDeity && view.key === DEITY_SLOT && view.status === 'open' ? { ...view, empty: emptyDeityMessage(context.profileName) } : view;
    }),
  );
  const hidden = characterSlots(document, context.slots)
    .filter((slot) => slot.status === SlotStatus.Hidden)
    .map((slot) => slotView(slot, Number(document.level), context, feats));

  return { slots: placed(document, slots), hidden };
}

/**
 * The slots with what places them in the timeline: the slot whose pick asks for each choice (its parent, whose
 * category it takes, so Assurance's skill sits under the Assurance pick), and the override each pick made anyway
 * carries (ADR 0018). A pick made anyway is not one that needs re-selection.
 */
function placed(document: CharacterDocument, slots: ReadonlyArray<SlotView>): Array<SlotView> {
  const byPick = new Map<string, SlotView>();

  for (const slot of slots) {
    if (slot.selection !== undefined && !byPick.has(slot.selection)) {
      byPick.set(slot.selection, slot);
    }
  }

  const parentOf = (slot: SlotView): SlotView | undefined => {
    const parent = slot.entry === undefined ? undefined : byPick.get(slot.entry);

    // A class's or ancestry's own feat slots belong to the level, not under the class or ancestry pick.
    if (parent === undefined || parent.key === slot.key || (slot.category === 'feats' && parent.kind === 'root')) {
      return undefined;
    }

    return parent;
  };

  /** The category a slot takes from its parents, the nearest that isn't itself nested first. */
  const categoryOf = (slot: SlotView, depth = 0): SlotCategory => {
    const parent = parentOf(slot);

    return parent === undefined || depth > 8 ? slot.category : categoryOf(parent, depth + 1);
  };

  return slots.map((slot) => {
    const parent = parentOf(slot);
    const record = pickOverrideOf(document, slot.key as never);
    const override = record === undefined ? {} : { override: record.note === undefined ? {} : { note: record.note } };

    return { ...slot, ...(parent === undefined ? {} : { parentKey: parent.key, category: categoryOf(slot) }), ...override };
  });
}

/** The kind of choice a slot is, as the timeline groups them: "Class feat", "Boosts", "Skill increase", "Spells"… */
function chipLabel(slot: SlotView): string {
  switch (slot.group) {
    case 'attributes':
      return 'Boosts';
    case 'spells':
      return 'Spells';
    case 'skills':
      return slot.kind === 'language' ? 'Languages' : slot.label;
    case 'feats':
      return slot.kind === 'choice' ? slot.label : 'Familiar';
    case 'class':
      return slot.kind === 'root' ? slot.label : 'Class choices';
    case 'ancestry':
    case 'heritage':
      return slot.kind === 'root' ? slot.label : 'Ancestry choices';
    case 'background':
      return slot.kind === 'root' ? slot.label : 'Background choices';
  }
}

/** Whether a slot's pick needs re-selection: invalid, and not made anyway on purpose (ADR 0018). */
export function needsReselection(slot: SlotView): boolean {
  return slot.status === 'invalid' && slot.override === undefined;
}

/** Whether a slot is a required choice left to make at or below level `current`, or a pick needing re-selection. */
export function isOpenRequired(slot: SlotView, current: number): boolean {
  return slot.level <= current && ((slot.required && slot.status === 'open') || needsReselection(slot));
}

/** The spell slots `slots` add, by entry and rank, in the order they come. */
function slotChanges(slots: ReadonlyArray<SlotView>): Array<SlotChange> {
  const changes = new Map<string, { entry: string; rank: 'cantrip' | number; count: number }>();

  for (const slot of slots) {
    if (slot.kind !== 'spell') {
      continue;
    }

    const match = /^(?:prepared|repertoire):(?:[^:]+:)*?(cantrip|\d+):\d+$/u.exec(slot.key);
    const rank = match?.[1] === undefined ? undefined : match[1] === 'cantrip' ? 'cantrip' : Number(match[1]);

    if (rank === undefined) {
      continue;
    }

    const entry = slot.hint ?? 'Spells';
    const key = `${entry}|${String(rank)}`;
    const change = changes.get(key) ?? { entry, rank, count: 0 };
    change.count += 1;
    changes.set(key, change);
  }

  return [...changes.values()];
}

/**
 * Levels 1–20 at a glance for the build timeline: each level's choices grouped by kind with their state, the class
 * features gained there (`features`, by level), the spell slots it adds, and whether the level is done, has open
 * choices or picks needing re-selection, or is still a plan. A pick made anyway counts as made.
 */
export function levelSummaries(slots: ReadonlyArray<SlotView>, current: number, features: ReadonlyMap<number, ReadonlyArray<FeatureEntry>>): Array<LevelSummary> {
  return Array.from({ length: 20 }, (_unused, index) => {
    const level = index + 1;
    const chips = new Map<string, { label: string; total: number; filled: number; open: number; invalid: number; planned: number; picks: Array<string> }>();
    const atLevel = slots.filter((each) => each.level === level);

    for (const slot of atLevel) {
      const label = chipLabel(slot);
      const chip = chips.get(label) ?? { label, total: 0, filled: 0, open: 0, invalid: 0, planned: 0, picks: [] };
      chip.total += 1;
      const status = slot.status === 'invalid' && slot.override !== undefined ? 'filled' : slot.status;

      if (status === 'filled' || status === 'open' || status === 'invalid' || status === 'planned') {
        chip[status] += 1;
      }

      if (slot.selectionName !== undefined) {
        chip.picks.push(slot.selectionName);
      }

      chips.set(label, chip);
    }

    const all = [...chips.values()];
    const invalid = all.some((chip) => chip.invalid > 0);
    const open = atLevel.some((slot) => slot.required && slot.status === 'open');
    const state: LevelSummary['state'] = invalid ? 'invalid' : level > current ? 'planned' : open ? 'open' : all.length === 0 ? 'empty' : 'done';
    const entries = [...(features.get(level) ?? [])];

    return {
      level,
      state,
      current: level === current,
      chips: all,
      features: entries.map((entry) => entry.name),
      featureEntries: entries,
      slotChanges: slotChanges(atLevel),
      requiredOpen: atLevel.filter((slot) => isOpenRequired(slot, current)).length,
      planned: atLevel.filter((slot) => slot.status === 'planned' && slot.selection !== undefined).length,
    };
  });
}

/** `document` with the pick in `key` taken out, so the slot reads open and offers what it would take. */
function withoutPick(document: CharacterDocument, key: string): CharacterDocument {
  const { [key]: _own, ...choices } = document.build.choices as Record<string, unknown>;

  return { ...document, build: { ...document.build, choices: choices as CharacterDocument['build']['choices'] } };
}

/** The level a planned slot opens at: options are read with the character at that level. */
function atLevel(document: CharacterDocument, level: number): CharacterDocument {
  return level > document.level ? { ...document, level: level as CharacterDocument['level'] } : document;
}

/** Why the option `value` may not be picked under the profile, if it may not. */
function profileRefusal(context: BuildContext, value: string): string | undefined {
  const pack = context.entryPacks.get(value);

  return pack === undefined || context.disallowed === undefined ? undefined : context.disallowed(pack);
}

/**
 * One option per deity when two books print it (ADR 0016): Player Core's twenty core deities are its own entries and
 * also Divine Mysteries' (ADR 0015). A deity whose other copy names its book among its sources is that copy's reprint
 * and is left out, so with both books on, Player Core's copy (whose sources name Divine Mysteries) is the one offered.
 * The character's current pick is always kept, so a Divine Mysteries pick still shows and resolves; only the choice
 * list changes, not what a pick may be.
 */
export function withoutReprintedDeities(context: BuildContext, values: ReadonlyArray<string>, current?: string): Array<string> {
  const deities = values.flatMap((value) => {
    const parsed = ContentId.safeParse(value);
    const entry = parsed.success ? context.slots.lookup.entry(parsed.data) : undefined;

    return entry === undefined || String(entry.kind) !== 'deity'
      ? []
      : [{ value, slug: String(entry.slug), pack: context.entryPacks.get(value), books: entry.sources.flatMap((source) => (source.kind === 'book' ? [String(source.book)] : [])) }];
  });
  const dropped = new Set<string>();

  for (const copy of deities) {
    const others = deities.filter((other) => other.value !== copy.value && other.slug === copy.slug);
    const reprinted = copy.pack !== undefined && others.some((other) => other.books.includes(copy.pack ?? ''));
    const keptCurrent = others.some((other) => other.value === current);

    if (copy.value !== current && (reprinted || keptCurrent)) {
      dropped.add(copy.value);
    }
  }

  return values.filter((value) => !dropped.has(value));
}

function sourceOf(context: BuildContext, value: string): { source?: string; homebrew?: boolean } {
  const packId = context.entryPacks.get(value);
  const pack = packId === undefined ? undefined : context.packs.get(packId);

  return pack === undefined ? {} : { source: pack.title, homebrew: pack.homebrew };
}

function entryFacts(context: BuildContext, value: string): Pick<OptionView, 'level' | 'rarity' | 'traits'> {
  // The full entry (with its traits and rarity), which the slot lookup's grant entries don't carry.
  const entry = entryIndex(context.registry).get(value) as { readonly level?: unknown; readonly rarity?: unknown; readonly traits?: unknown } | undefined;

  if (entry === undefined) {
    return {};
  }

  return {
    ...(typeof entry.level === 'number' ? { level: entry.level } : {}),
    ...(entry.rarity === undefined ? {} : { rarity: String(entry.rarity) }),
    ...(Array.isArray(entry.traits) ? { traits: entry.traits.map(String) } : {}),
  };
}

function plainText(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(plainText).join('');
  }

  if (value !== null && typeof value === 'object') {
    const node = value as { readonly text?: unknown; readonly content?: unknown; readonly label?: unknown; readonly items?: unknown };

    return [node.text, node.label, node.content, node.items].map(plainText).join(' ').replaceAll(/\s+/gu, ' ').trim();
  }

  return '';
}

/** What an option's entry adds to a picker row: its action cost, the choices it opens, and its text to search. */
interface EntryExtras {
  readonly actionCost?: ActionCost;
  readonly opensChoices?: ReadonlyArray<string>;
  readonly text?: string;
}

const EXTRAS = new WeakMap<ContentRegistry, Map<string, EntryExtras>>();
const ENTRY_INDEX = new WeakMap<ContentRegistry, Map<string, { readonly data?: unknown; readonly description?: unknown; readonly rules?: unknown }>>();

const COSTS: ReadonlySet<string> = new Set(['one', 'two', 'three', 'free', 'reaction']);

/** A feat's action, or a spell's casting time, as a cost glyph; undefined for a passive feat. */
function actionCostOf(data: unknown): ActionCost | undefined {
  const record = data !== null && typeof data === 'object' ? (data as Record<string, unknown>) : {};
  const action = record['action'] as { readonly cost?: unknown; readonly upTo?: unknown } | undefined;

  if (action !== undefined && typeof action === 'object') {
    return action.upTo === undefined ? (COSTS.has(String(action.cost)) ? (String(action.cost) as ActionCost) : undefined) : 'variable';
  }

  const time = record['time'] as { readonly type?: unknown; readonly cost?: unknown; readonly upTo?: unknown } | undefined;

  if (time === undefined || typeof time !== 'object') {
    return undefined;
  }

  if (time.type === 'actions') {
    return time.upTo === undefined ? (COSTS.has(String(time.cost)) ? (String(time.cost) as ActionCost) : undefined) : 'variable';
  }

  return time.type === 'time' ? 'longer' : undefined;
}

/** Every content entry of `registry` by id, with its data, text and rules; built once per registry. */
function entryIndex(registry: ContentRegistry): Map<string, { readonly data?: unknown; readonly description?: unknown; readonly rules?: unknown }> {
  const known = ENTRY_INDEX.get(registry);

  if (known !== undefined) {
    return known;
  }

  const index = new Map<string, { readonly data?: unknown; readonly description?: unknown; readonly rules?: unknown }>();

  for (const pack of registry.packs) {
    for (const entry of pack.otherEntries) {
      index.set(String(entry.id), entry as { readonly data?: unknown; readonly description?: unknown; readonly rules?: unknown });
    }
  }

  ENTRY_INDEX.set(registry, index);

  return index;
}

/** What an option's entry adds to its picker row, read once per registry and entry. */
export function entryExtras(registry: ContentRegistry, value: string): EntryExtras {
  const cache = EXTRAS.get(registry) ?? new Map<string, EntryExtras>();
  EXTRAS.set(registry, cache);
  const known = cache.get(value);

  if (known !== undefined) {
    return known;
  }

  const entry = entryIndex(registry).get(value);
  const parsed = AncestryId.safeParse(value);
  const ancestry = entry === undefined && parsed.success ? registry.ancestry(parsed.data) : undefined;
  const description = entry?.description ?? (ancestry?.definition as { readonly description?: unknown } | undefined)?.description;
  const rules = Array.isArray(entry?.rules) ? (entry.rules as ReadonlyArray<{ readonly key?: unknown; readonly prompt?: unknown }>) : [];
  const prompts = rules.flatMap((rule) => (rule.key === 'ChoiceSet' ? [typeof rule.prompt === 'string' && rule.prompt !== '' ? rule.prompt : 'Make a choice.'] : []));
  const cost = actionCostOf(entry?.data);
  const text = plainText(description).toLowerCase();
  const extras: EntryExtras = {
    ...(cost === undefined ? {} : { actionCost: cost }),
    ...(prompts.length === 0 ? {} : { opensChoices: prompts }),
    ...(text === '' ? {} : { text }),
  };
  cache.set(value, extras);

  return extras;
}

/** The picker tab beside the slot's own kind an option falls under, by its traits. */
function scopeOf(traits: ReadonlyArray<string> | undefined): Pick<OptionView, 'scope'> {
  if (traits?.includes('dedication') === true) {
    return { scope: 'dedication' };
  }

  return traits?.includes('archetype') === true ? { scope: 'archetype' } : {};
}

const CHECK_STATUSES: Readonly<Record<string, PrerequisiteCheck['status']>> = { met: 'met', unmet: 'unmet', unknown: 'unknown' };

/**
 * What the slot `key` offers, available or not: every option, with why one is not available. A feat slot lists its
 * feats with their prerequisites (met, unmet or unknown); other slots list what `slotCandidates` accepts. Read with
 * the slot's own pick left out, at the level the slot opens.
 */
export function slotOptions(document: CharacterDocument, key: string, context: BuildContext, level: number): Array<OptionView> {
  const read = atLevel(withoutPick(document, key), level);
  const current = document.build.choices[key as keyof typeof document.build.choices];
  const slot = characterSlots(read, context.slots).find((each) => String(each.key) === key);

  if (slot === undefined) {
    return [];
  }

  const available = new Set(slotCandidates(read, context.slots, slot).map(String));
  const feat = featSlots(read, context.slots).find((each) => String(each.key) === key);
  const isCurrent = (value: string): { current?: boolean } => (current !== undefined && String(current) === value ? { current: true } : {});

  if (feat !== undefined) {
    return feat.options.map((option): OptionView => {
      const value = String(option.value);
      const refused = profileRefusal(context, value);
      const ok = available.has(value) && refused === undefined;
      const prerequisites = option.prerequisites === undefined ? undefined : plainText(option.prerequisites);
      const unmetClauses = (option.clauses ?? []).filter((clause) => clause.status !== 'met').map((clause) => `${String(clause.text)} (${clause.status})`);
      let note: string | undefined;
      let unchecked = false;

      if (refused !== undefined) {
        note = refused;
      } else if (!ok) {
        if (option.locked !== undefined) {
          note = 'Another dedication needs more of its archetype feats first';
        } else if (option.status === 'unmet') {
          note = `Prerequisites not met${unmetClauses.length > 0 ? `: ${unmetClauses.join('; ')}` : prerequisites === undefined ? '' : `: ${prerequisites}`}`;
        } else if (option.status === 'unknown') {
          const unknownClauses = (option.clauses ?? []).filter((clause) => clause.status === 'unknown').map((clause) => String(clause.text));
          const text = unknownClauses.length > 0 ? unknownClauses.join('; ') : prerequisites;
          note = `Prerequisites not checked${text === undefined ? '' : `: ${text}`}. Pick it if you meet them.`;
          unchecked = true;
        } else {
          note = 'Already taken or granted another way';
        }
      }

      const clauses = option.clauses ?? [];
      const checks: Array<PrerequisiteCheck> =
        clauses.length > 0
          ? clauses.map((clause) => ({ text: String(clause.text), status: CHECK_STATUSES[String(clause.status)] ?? 'unknown' }))
          : prerequisites === undefined
            ? []
            : [{ text: prerequisites, status: CHECK_STATUSES[String(option.status)] ?? 'unknown' }];
      const facts = entryFacts(context, value);

      return {
        value,
        label: String(option.label),
        available: ok,
        level: Number(option.level),
        ...(note === undefined ? {} : { note }),
        ...(prerequisites === undefined ? {} : { prerequisites }),
        ...(checks.length === 0 ? {} : { prerequisiteChecks: checks }),
        ...(unchecked ? { unchecked: true } : {}),
        ...facts,
        ...scopeOf(facts.traits),
        ...entryExtras(context.registry, value),
        ...sourceOf(context, value),
        ...isCurrent(value),
      };
    });
  }

  if (slot.status === SlotStatus.Hidden) {
    return [];
  }

  const spells = spellContent(context.registry);
  const skills = skillContent(context.registry);
  // A skill slot offers well over a hundred Lores beside the sixteen skills: alphabetical order alone would put
  // Absalom, Academia and Accounting Lore first. The skills come first, then the Lores, each alphabetical.
  const isLore = (value: string): number => {
    const selector = slot.subject.kind === SlotSubjectKind.Skill ? skills.skill(value as never)?.selector : undefined;

    return Number(selector !== undefined && (String(selector) === 'skill:lore' || String(selector).startsWith('skill:lore:')));
  };

  return withoutReprintedDeities(context, [...available], current === undefined ? undefined : String(current)).map((value): OptionView => {
    const refused = profileRefusal(context, value);
    const engineRefusal = slotRefusal(document, context.slots, { slot: slot.key, selection: value as never });
    const refusal = refused === undefined ? (engineRefusal === undefined ? undefined : englishMessage(engineRefusal.message)) : refused;
    const spell = slot.subject.kind === SlotSubjectKind.Spell || slot.subject.kind === SlotSubjectKind.Signature || slot.subject.kind === SlotSubjectKind.FamiliarSpell ? spells.spell(value as never) : undefined;
    const skill = slot.subject.kind === SlotSubjectKind.Skill ? skills.skill(value as never) : undefined;
    const label = spell === undefined ? skill === undefined ? pickName(context, value) : String(skill.name) : String(spell.name);
    const detail =
      spell === undefined
        ? undefined
        : `${spell.cantrip ? 'Cantrip' : `Rank ${spell.rank}`} · ${spell.traditions.join(', ') || 'no tradition'}${spell.rarity === 'common' ? '' : ` · ${spell.rarity}`}`;

    return {
      value,
      label,
      available: refusal === undefined,
      ...(refusal === undefined ? {} : { note: refusal }),
      ...(detail === undefined ? {} : { detail }),
      ...entryFacts(context, value),
      ...(spell === undefined ? {} : { level: spell.cantrip ? 0 : Number(spell.rank) }),
      ...entryExtras(context.registry, value),
      ...sourceOf(context, value),
      ...isCurrent(value),
    };
  }).toSorted((left, right) => isLore(left.value) - isLore(right.value) || left.label.localeCompare(right.label));
}

/** The six attributes in the order the sheet lists them. */
export const ATTRIBUTE_KEYS: ReadonlyArray<string> = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

/** One attribute in one boost set: whether it is boosted there, and what clicking it does. */
export interface BoostCellView {
  /** Boosted by this set. */
  readonly checked: boolean;
  /** A fixed boost of the set (an ancestry's own), which can't be changed. */
  readonly locked: boolean;
  /** The slot clicking it fills (unchecked) or clears (checked); absent when it can't be clicked. */
  readonly slot?: string;
  /** Why it can't be clicked. */
  readonly reason?: string;
}

/** One set of boosts given together: an ancestry's, a background's, a class's key attribute, or the free boosts of a level. */
export interface BoostColumnView {
  readonly key: string;
  readonly label: string;
  readonly level: number;
  readonly source: string;
  /** Boosts placed and to place in this set. */
  readonly placed: number;
  readonly total: number;
  /** Above the character's level: a plan. */
  readonly planned: boolean;
  /** Picks in this set that need re-selection. */
  readonly invalid: number;
  readonly cells: Readonly<Record<string, BoostCellView>>;
}

/**
 * Every attribute boost of the character in one table (ADR 0018, after the design brief's R4): a column per set (the
 * ancestry, background and class at 1st level, the free boosts at 1st, 5th, 10th, 15th and 20th level), a row per
 * attribute, with the ancestry's flaws, the voluntary flaws taken, the key attribute and the partial boosts. Cells say
 * which slot a click fills or clears, worked out from the engine's boost sets, so the table never guesses a rule.
 */
export interface BoostTableView {
  readonly attributes: ReadonlyArray<string>;
  readonly columns: ReadonlyArray<BoostColumnView>;
  readonly ancestryFlaws: ReadonlyArray<string>;
  readonly voluntaryFlaws: ReadonlyArray<{ readonly key: string; readonly attribute: string }>;
  readonly alternate: boolean;
  readonly partial: ReadonlyArray<string>;
  readonly keyAttribute?: string;
}

const SOURCE_LABELS: Readonly<Record<string, string>> = {
  ancestry: 'Ancestry',
  background: 'Background',
  class: 'Class key',
  'second-class': 'Second class key',
  free: 'Free',
  apex: 'Apex',
};

/** The boost table of `document`, its slots as `slots` read them. */
export function boostTable(document: CharacterDocument, context: BuildContext, slots: ReadonlyArray<SlotView>): BoostTableView {
  const { boosts } = context.slots;
  const byKey = new Map(slots.map((slot) => [slot.key, slot]));
  const level = Number(document.level);
  const alternate = usesAlternateBoosts(document);
  const ancestryId = document.build.choices[ANCESTRY_SLOT];
  const ancestry = ancestryId === undefined || alternate ? undefined : boosts.ancestry(ancestryId as never);

  const columns = boostSets(document, boosts).map((set): BoostColumnView => {
    const label = set.source === 'free' && set.level > 1 ? `Level ${set.level}` : (SOURCE_LABELS[set.source] ?? humanise(set.source));
    const picks = set.slots.map((slot) => {
      const view = byKey.get(String(slot.key));

      return { key: String(slot.key), options: slot.options.map(String), pick: view?.selection, view };
    });
    const raised = new Set([...set.fixed.map(String), ...picks.flatMap((pick) => (pick.pick === undefined ? [] : [pick.pick]))]);
    const cells = Object.fromEntries(
      ATTRIBUTE_KEYS.map((attribute): [string, BoostCellView] => {
        if (set.fixed.map(String).includes(attribute)) {
          return [attribute, { checked: true, locked: true, reason: `${label}: a fixed boost` }];
        }

        const holder = picks.find((pick) => pick.pick === attribute);

        if (holder !== undefined) {
          return [attribute, { checked: true, locked: false, slot: holder.key }];
        }

        const offering = picks.filter((pick) => pick.options.includes(attribute));

        if (offering.length === 0) {
          return [attribute, { checked: false, locked: false, reason: picks.length === 0 ? 'Nothing to place here' : 'This set does not offer it' }];
        }

        const empty = offering.find((pick) => pick.pick === undefined);

        if (empty !== undefined) {
          return [attribute, raised.has(attribute) ? { checked: false, locked: false, reason: 'This set already boosts it' } : { checked: false, locked: false, slot: empty.key }];
        }

        // A set of one boost (a key attribute) changes its pick; a full set of several asks to clear one first.
        const only = picks.length === 1 ? picks[0] : undefined;

        return [attribute, only === undefined ? { checked: false, locked: false, reason: `All ${picks.length} boosts are placed: clear one first` } : { checked: false, locked: false, slot: only.key }];
      }),
    );

    return {
      key: `${set.level}:${set.source}`,
      label,
      level: set.level,
      source: set.source,
      placed: picks.filter((pick) => pick.pick !== undefined).length,
      total: picks.length,
      planned: set.level > level,
      invalid: picks.filter((pick) => pick.view !== undefined && needsReselection(pick.view)).length,
      cells,
    };
  });

  const keyAttribute = columns.find((column) => column.source === 'class' && column.level === 1);
  const key = keyAttribute === undefined ? undefined : ATTRIBUTE_KEYS.find((attribute) => keyAttribute.cells[attribute]?.checked === true);

  return {
    attributes: ATTRIBUTE_KEYS,
    columns,
    ancestryFlaws: (ancestry?.flaws ?? []).map(String),
    voluntaryFlaws: flawSlots(document, boosts).flatMap((slot) => (slot.pick === undefined ? [] : [{ key: String(slot.key), attribute: String(slot.pick) }])),
    alternate,
    partial: partialBoosts(document, boosts).map(String),
    ...(key === undefined ? {} : { keyAttribute: key }),
  };
}
