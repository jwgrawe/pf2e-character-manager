import * as z from 'zod';

import { DEFAULT_BOOKS } from '../engine/content-index';
import { CampaignProfile, DEFAULT_PROFILE_ID, newProfile } from '../engine/profile';

/** `library.json` version 1 (before profiles): the books enabled for the whole library. */
export const LibrarySettingsV1 = z.object({
  version: z.literal(1).default(1),
  /** Official packs enabled for building characters (core-rules is always loaded). */
  books: z.array(z.string()).default([...DEFAULT_BOOKS]),
});

export type LibrarySettingsV1 = z.infer<typeof LibrarySettingsV1>;

export const CURRENT_SETTINGS_VERSION = 3;

const settingsFields = {
  profiles: z.array(CampaignProfile).min(1, 'A library has at least one profile'),
  defaultProfile: z.string(),
};

/** `library.json` version 2 (ADR 0012): campaign profiles, before the start-up character. */
export const LibrarySettingsV2 = z.object({ version: z.literal(2), ...settingsFields });

/**
 * `library.json`: the library's campaign profiles (ADR 0012). Every character belongs to one of them; new characters
 * and characters written before profiles go to `defaultProfile`. Version 3 (ADR 0017) adds `startCharacter`: the file
 * name of the character the app opens when it starts (at most one).
 */
export const LibrarySettings = z
  .object({
    version: z.literal(CURRENT_SETTINGS_VERSION),
    ...settingsFields,
    startCharacter: z
      .string()
      .regex(/^[^./\\][^/\\]*\.json$/u, 'A character file name in characters/')
      .optional(),
  })
  .superRefine((settings, context) => {
    const ids = settings.profiles.map((profile) => profile.id);

    if (new Set(ids).size !== ids.length) {
      context.addIssue({ code: 'custom', path: ['profiles'], message: 'Profile ids must be unique' });
    }

    if (!ids.includes(settings.defaultProfile)) {
      context.addIssue({ code: 'custom', path: ['defaultProfile'], message: `No profile ${settings.defaultProfile}` });
    }
  });

export type LibrarySettings = z.infer<typeof LibrarySettings>;

/** Version 1 settings as the current version: one profile, "Default", with the library's books and nothing optional. */
export function migrateSettingsV1(v1: LibrarySettingsV1): LibrarySettings {
  return {
    version: CURRENT_SETTINGS_VERSION,
    profiles: [newProfile(DEFAULT_PROFILE_ID, 'Default', v1.books)],
    defaultProfile: DEFAULT_PROFILE_ID,
  };
}

export const DEFAULT_SETTINGS: LibrarySettings = migrateSettingsV1(LibrarySettingsV1.parse({}));

export interface SettingsRead {
  readonly settings: LibrarySettings;
  /** Set when the file was an older version and was upgraded in memory (it is written back by the caller). */
  readonly upgradedFrom?: number;
}

function issueText(error: z.ZodError): string {
  return error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`).join('; ');
}

/** Reads `library.json`, upgrading version 1; a missing file gives the defaults, an invalid one throws a readable error. */
export function readSettingsFile(text: string | undefined): SettingsRead {
  if (text === undefined) {
    return { settings: DEFAULT_SETTINGS };
  }

  const raw: unknown = JSON.parse(text);
  const version = (raw as { readonly version?: unknown } | null)?.version;

  if (version === undefined || version === 1) {
    const v1 = LibrarySettingsV1.safeParse(raw);

    if (!v1.success) {
      throw new Error(`library.json is invalid: ${issueText(v1.error)}`);
    }

    return { settings: migrateSettingsV1(v1.data), upgradedFrom: 1 };
  }

  if (typeof version === 'number' && version > CURRENT_SETTINGS_VERSION) {
    throw new Error(`library.json was written by a newer version of this app (version ${version})`);
  }

  if (version === 2) {
    // Version 3 only adds the optional start-up character: a version 2 file reads as it is, with none.
    const v2 = LibrarySettingsV2.safeParse(raw);

    if (!v2.success) {
      throw new Error(`library.json is invalid: ${issueText(v2.error)}`);
    }

    const upgraded = LibrarySettings.safeParse({ ...v2.data, version: CURRENT_SETTINGS_VERSION });

    if (!upgraded.success) {
      throw new Error(`library.json is invalid: ${issueText(upgraded.error)}`);
    }

    return { settings: upgraded.data, upgradedFrom: 2 };
  }

  const parsed = LibrarySettings.safeParse(raw);

  if (!parsed.success) {
    throw new Error(`library.json is invalid: ${issueText(parsed.error)}`);
  }

  return { settings: parsed.data };
}

/** Reads `library.json` (see `readSettingsFile`), for callers that don't need to know it was upgraded. */
export function readSettings(text: string | undefined): LibrarySettings {
  return readSettingsFile(text).settings;
}

/**
 * After upgrading from version 1, the default profile allows every homebrew pack a character used (homebrew used to be
 * enabled per character), so no character loses content it picked.
 */
export function withCharacterHomebrew(settings: LibrarySettings, used: ReadonlyArray<ReadonlyArray<string>>): LibrarySettings {
  const packs = [...new Set(used.flat())].toSorted();

  if (packs.length === 0) {
    return settings;
  }

  return {
    ...settings,
    profiles: settings.profiles.map((profile) =>
      profile.id === settings.defaultProfile ? { ...profile, homebrew: [...new Set([...profile.homebrew, ...packs])].toSorted() } : profile,
    ),
  };
}

export function writeSettings(settings: LibrarySettings): string {
  return `${JSON.stringify(LibrarySettings.parse(settings), null, 2)}\n`;
}
