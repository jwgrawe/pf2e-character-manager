/**
 * What the app keeps in a character file beside Pioneer's character (ADR 0012): the character's campaign profile and
 * the player's free text — named note sections, notes on picks and items, and custom text-only entries. It is the
 * `manager` member of the file, versioned on its own (`schemaVersion`) and upgraded on read. Labelled manual
 * adjustments are not here: they are Pioneer custom effects in the character itself, so the engine applies them.
 * Pure: no I/O.
 */
import * as z from 'zod';

import { DEFAULT_PROFILE_ID, ProfileId } from './profile';

/** The file member that holds the app's own part of a character file. */
export const EXTRAS_KEY = 'manager';

/**
 * The current version of the `manager` member. A file without one is version 0 (written before profiles); version 2
 * added companions and familiars as custom entry kinds (ADR 0013), which a version 1 reader would refuse.
 */
export const CURRENT_EXTRAS_VERSION = 2;

const TEXT_MAX = 100_000;
const SECTIONS_MAX = 50;
const ENTRY_NOTES_MAX = 500;
const CUSTOM_ENTRIES_MAX = 200;

export const NoteSection = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/u),
  title: z.string().trim().min(1, 'A note section needs a title').max(80),
  text: z.string().max(TEXT_MAX),
});

export type NoteSection = z.infer<typeof NoteSection>;

/** `companion` and `familiar` (version 2): a named creature with notes; its stat block is not computed (engine backlog). */
export const CUSTOM_ENTRY_KINDS = ['ability', 'action', 'item', 'feature', 'note', 'companion', 'familiar'] as const;

export type CustomEntryKind = (typeof CUSTOM_ENTRY_KINDS)[number];

export const ACTION_COSTS = ['1', '2', '3', 'reaction', 'free'] as const;

/** A custom entry: a name, text and optional traits, with no mechanics. */
export const CustomEntry = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/u),
  kind: z.enum(CUSTOM_ENTRY_KINDS),
  name: z.string().trim().min(1, 'A custom entry needs a name').max(120),
  text: z.string().max(20_000).default(''),
  traits: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  /** The action cost of an action or ability, when it has one. */
  actions: z.enum(ACTION_COSTS).optional(),
});

export type CustomEntry = z.infer<typeof CustomEntry>;

/**
 * What an entry note is attached to: a build pick by slot (`slot:<key>`), an inventory line (`item:<line id>`), a
 * spell or other content entry (`entry:<id>`) or a custom entry (`custom:<id>`).
 */
export const EntryNoteKey = z.string().regex(/^(?:slot|item|entry|custom):[^\s]{1,200}$/u, 'Not a note target');

export const CharacterExtras = z.object({
  schemaVersion: z.literal(CURRENT_EXTRAS_VERSION),
  profile: ProfileId,
  notes: z.array(NoteSection).max(SECTIONS_MAX).default([]),
  entryNotes: z
    .record(EntryNoteKey, z.string().min(1).max(TEXT_MAX))
    .refine((notes) => Object.keys(notes).length <= ENTRY_NOTES_MAX, `At most ${ENTRY_NOTES_MAX} entry notes`)
    .default({}),
  customEntries: z.array(CustomEntry).max(CUSTOM_ENTRIES_MAX).default([]),
});

export type CharacterExtras = z.infer<typeof CharacterExtras>;

/** The note sections a character starts with. */
export const DEFAULT_SECTIONS: ReadonlyArray<Pick<NoteSection, 'id' | 'title'>> = [
  { id: 'backstory', title: 'Backstory' },
  { id: 'appearance', title: 'Appearance' },
  { id: 'personality', title: 'Personality' },
  { id: 'allies', title: 'Allies and contacts' },
  { id: 'sessions', title: 'Session notes' },
];

/** Fresh extras for a character in `profile`. */
export function newExtras(profile: string = DEFAULT_PROFILE_ID): CharacterExtras {
  return {
    schemaVersion: CURRENT_EXTRAS_VERSION,
    profile,
    notes: DEFAULT_SECTIONS.map((section) => ({ ...section, text: '' })),
    entryNotes: {},
    customEntries: [],
  };
}

/** Text Pioneer's character already carries (an import's notes, appearance, personality), as plain text. */
export interface ImportedText {
  readonly notes?: string;
  readonly appearance?: string;
  readonly personality?: string;
}

export interface ExtrasRead {
  readonly extras: CharacterExtras;
  /** The version the file had, when it was upgraded (0: no `manager` member). */
  readonly upgradedFrom?: number;
}

/** Thrown for a `manager` member this app cannot read: newer than it, or invalid. */
export class ExtrasError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'ExtrasError';
  }
}

/**
 * Reads a file's `manager` member, upgrading older versions. Version 0 (no member: files written before profiles)
 * becomes version 1 in `defaultProfile`, with the default note sections, and any notes, appearance or personality
 * text Pioneer's character carries copied into its sections, so nothing an import brought is lost.
 */
export function readExtras(raw: unknown, context: { readonly defaultProfile: string; readonly imported?: ImportedText }): ExtrasRead {
  if (raw === undefined || raw === null) {
    const fresh = newExtras(context.defaultProfile);
    const imported = context.imported ?? {};
    const notes = fresh.notes.map((section) => {
      const text = section.id === 'appearance' ? imported.appearance : section.id === 'personality' ? imported.personality : undefined;

      return text === undefined || text.trim() === '' ? section : { ...section, text };
    });

    if (imported.notes !== undefined && imported.notes.trim() !== '') {
      notes.push({ id: 'imported-notes', title: 'Notes', text: imported.notes });
    }

    return { extras: { ...fresh, notes }, upgradedFrom: 0 };
  }

  const version = (raw as { readonly schemaVersion?: unknown }).schemaVersion;

  if (typeof version === 'number' && version > CURRENT_EXTRAS_VERSION) {
    throw new ExtrasError(`The file's notes and profile were written by a newer version of this app (version ${version}); update the app to read them`);
  }

  // Version 1 had the same shape with fewer custom entry kinds: it reads as version 2 unchanged.
  const upgraded = version === 1 && raw !== null && typeof raw === 'object' ? { ...raw, schemaVersion: CURRENT_EXTRAS_VERSION } : raw;
  const parsed = CharacterExtras.safeParse(upgraded);

  if (!parsed.success) {
    throw new ExtrasError(
      `The file's notes and profile are invalid: ${parsed.error.issues.map((issue) => `${['manager', ...issue.path].join('.')}: ${issue.message}`).join('; ')}`,
    );
  }

  return version === 1 ? { extras: parsed.data, upgradedFrom: 1 } : { extras: parsed.data };
}

/** A character file split into Pioneer's part (what its reader takes) and the app's `manager` member. */
export function splitCharacterFile(json: unknown): { readonly pioneer: unknown; readonly extras: unknown } {
  if (json === null || typeof json !== 'object' || Array.isArray(json) || !(EXTRAS_KEY in json)) {
    return { pioneer: json, extras: undefined };
  }

  const { [EXTRAS_KEY]: extras, ...pioneer } = json as Record<string, unknown>;

  return { pioneer, extras };
}

/** Pioneer's file with the app's `manager` member added at the end. */
export function joinCharacterFile(pioneer: Record<string, unknown>, extras: CharacterExtras): Record<string, unknown> {
  return { ...pioneer, [EXTRAS_KEY]: CharacterExtras.parse(extras) };
}

/** Plain text of Pioneer rich text (block and inline nodes), paragraphs on their own lines. */
export function richTextPlain(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }

  if (Array.isArray(value)) {
    return value
      .map(richTextPlain)
      .filter((part) => part !== '')
      .join(value.every((node) => node !== null && typeof node === 'object' && 'type' in node && ['paragraph', 'heading', 'list'].includes(String((node as { type: unknown }).type))) ? '\n\n' : '');
  }

  if (value !== null && typeof value === 'object') {
    const node = value as { readonly type?: unknown; readonly text?: unknown; readonly content?: unknown; readonly children?: unknown; readonly items?: unknown; readonly label?: unknown };

    if (node.type === 'line-break') {
      return '\n';
    }

    return [node.text, node.label, node.content, node.children, node.items].map(richTextPlain).join('');
  }

  return '';
}

/** A section id for a new section titled `title`, unique among `sections`. */
export function sectionIdFor(title: string, sections: ReadonlyArray<Pick<NoteSection, 'id'>>): string {
  const taken = new Set(sections.map((section) => section.id));
  const slug =
    title
      .toLowerCase()
      .replaceAll(/[^a-z0-9]+/gu, '-')
      .replaceAll(/^-+|-+$/gu, '')
      .slice(0, 48) || 'section';
  let candidate = slug;

  for (let counter = 2; taken.has(candidate); counter += 1) {
    candidate = `${slug}-${counter}`;
  }

  return candidate;
}
