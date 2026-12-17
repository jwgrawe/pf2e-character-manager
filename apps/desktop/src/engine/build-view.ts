/**
 * The builder's view of a character: every choice slot from 1st to 20th level with its status (open, filled, planned,
 * invalid), and what each slot offers. Read from the character domain's slot model (`levelTimeline`,
 * `characterSlots`, `slotCandidates`, `featSlots`), so the builder offers exactly what the engine accepts. Pure:
 * no I/O, plain serialisable data; runs in the engine worker and in tests.
 */
import {
  characterSlots,
  DEITY_SLOT,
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
import { ContentId } from '@pioneer/rules/sdk';

import { englishMessage } from './messages';
import { humanise } from './sheet-view';

/** Which creation step a slot belongs to; the level-up view groups by level instead. */
export type SlotGroup = 'ancestry' | 'heritage' | 'background' | 'class' | 'attributes' | 'skills' | 'feats' | 'spells';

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

/** One level of the timeline: its choices by kind, their state, and the class features gained there. */
export interface LevelSummary {
  readonly level: number;
  readonly state: 'done' | 'open' | 'invalid' | 'planned' | 'empty';
  readonly current: boolean;
  readonly chips: ReadonlyArray<LevelChip>;
  readonly features: ReadonlyArray<string>;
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

/** One slot as the builder shows it, at `level` (where it opens). */
export function slotView(slot: CharacterSlot, level: number, context: BuildContext, feats: ReadonlySet<string>): SlotView {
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

  return { slots, hidden };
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

/**
 * Levels 1–20 at a glance for the build timeline: each level's choices grouped by kind with their state, the class
 * features gained there (`features`, by level), and whether the level is done, has open choices or picks needing
 * re-selection, or is still a plan.
 */
export function levelSummaries(slots: ReadonlyArray<SlotView>, current: number, features: ReadonlyMap<number, ReadonlyArray<string>>): Array<LevelSummary> {
  return Array.from({ length: 20 }, (_unused, index) => {
    const level = index + 1;
    const chips = new Map<string, { label: string; total: number; filled: number; open: number; invalid: number; planned: number; picks: Array<string> }>();

    for (const slot of slots.filter((each) => each.level === level)) {
      const label = chipLabel(slot);
      const chip = chips.get(label) ?? { label, total: 0, filled: 0, open: 0, invalid: 0, planned: 0, picks: [] };
      chip.total += 1;

      if (slot.status === 'filled' || slot.status === 'open' || slot.status === 'invalid' || slot.status === 'planned') {
        chip[slot.status] += 1;
      }

      if (slot.selectionName !== undefined) {
        chip.picks.push(slot.selectionName);
      }

      chips.set(label, chip);
    }

    const all = [...chips.values()];
    const invalid = all.some((chip) => chip.invalid > 0);
    const open = all.some((chip) => chip.open > 0);
    const state: LevelSummary['state'] = invalid ? 'invalid' : level > current ? 'planned' : open ? 'open' : all.length === 0 ? 'empty' : 'done';

    return { level, state, current: level === current, chips: all, features: [...(features.get(level) ?? [])] };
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
  const parsed = ContentId.safeParse(value);
  const entry = parsed.success ? context.slots.lookup.entry(parsed.data) : undefined;

  if (entry === undefined) {
    return {};
  }

  const level = 'level' in entry && typeof entry.level === 'number' ? { level: entry.level } : {};

  return {
    ...level,
    ...('rarity' in entry && entry.rarity !== undefined ? { rarity: String(entry.rarity) } : {}),
    ...('traits' in entry && Array.isArray(entry.traits) ? { traits: entry.traits.map(String) } : {}),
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

      return {
        value,
        label: String(option.label),
        available: ok,
        level: Number(option.level),
        ...(note === undefined ? {} : { note }),
        ...(prerequisites === undefined ? {} : { prerequisites }),
        ...(unchecked ? { unchecked: true } : {}),
        ...entryFacts(context, value),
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
      ...sourceOf(context, value),
      ...isCurrent(value),
    };
  }).toSorted((left, right) => isLore(left.value) - isLore(right.value) || left.label.localeCompare(right.label));
}
