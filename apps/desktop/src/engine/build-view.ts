/**
 * The builder's view of a character: every choice slot from 1st to 20th level with its status (open, filled, planned,
 * invalid), and what each slot offers. Read from the character domain's slot model (`levelTimeline`,
 * `characterSlots`, `slotCandidates`, `featSlots`), so the builder offers exactly what the engine accepts. Pure:
 * no I/O, plain serialisable data; runs in the engine worker and in tests.
 */
import {
  characterSlots,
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
}

/** The pack each entry of `registry` comes from, by entry id. */
export function entryPackIndex(registry: ContentRegistry): Map<string, string> {
  const index = new Map<string, string>();

  for (const pack of registry.packs) {
    for (const entry of pack.otherEntries) {
      index.set(String(entry.id), String(pack.id));
    }

    for (const ancestry of pack.ancestries) {
      index.set(String((ancestry as { readonly id?: unknown }).id), String(pack.id));
    }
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

/** Every slot from 1st to 20th level, each at the level it opens, and the picks kept for slots the character lost. */
export function buildSlots(document: CharacterDocument, context: BuildContext): { slots: Array<SlotView>; hidden: Array<SlotView> } {
  const feats = featKeys(document, context.slots);
  const slots = levelTimeline(document, context.slots).flatMap((row) =>
    row.slots.map((slot) => slotView(slot, Number(row.level), context, feats)),
  );
  const hidden = characterSlots(document, context.slots)
    .filter((slot) => slot.status === SlotStatus.Hidden)
    .map((slot) => slotView(slot, Number(document.level), context, feats));

  return { slots, hidden };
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
      const ok = available.has(value);
      const prerequisites = option.prerequisites === undefined ? undefined : plainText(option.prerequisites);
      const unmetClauses = (option.clauses ?? []).filter((clause) => clause.status !== 'met').map((clause) => `${String(clause.text)} (${clause.status})`);
      let note: string | undefined;

      if (!ok) {
        if (option.locked !== undefined) {
          note = 'Another dedication needs more of its archetype feats first';
        } else if (option.status === 'unmet') {
          note = `Prerequisites not met${unmetClauses.length > 0 ? `: ${unmetClauses.join('; ')}` : prerequisites === undefined ? '' : `: ${prerequisites}`}`;
        } else if (option.status === 'unknown') {
          note = `Prerequisites can't be checked automatically${prerequisites === undefined ? '' : `: ${prerequisites}`}`;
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

  return [...available].map((value): OptionView => {
    const refusal = slotRefusal(document, context.slots, { slot: slot.key, selection: value as never });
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
      ...(refusal === undefined ? {} : { note: englishMessage(refusal.message) }),
      ...(detail === undefined ? {} : { detail }),
      ...entryFacts(context, value),
      ...sourceOf(context, value),
      ...isCurrent(value),
    };
  }).toSorted((left, right) => left.label.localeCompare(right.label));
}
