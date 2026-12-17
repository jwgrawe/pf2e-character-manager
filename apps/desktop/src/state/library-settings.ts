import * as z from 'zod';

import { DEFAULT_BOOKS } from '../engine/content-index';

/** `library.json`: per-library settings, so a library carries the books its campaign uses. */
export const LibrarySettings = z.object({
  version: z.literal(1).default(1),
  /** Official packs enabled for building characters (core-rules is always loaded). */
  books: z.array(z.string()).default([...DEFAULT_BOOKS]),
});

export type LibrarySettings = z.infer<typeof LibrarySettings>;

export const DEFAULT_SETTINGS: LibrarySettings = LibrarySettings.parse({});

/** Reads `library.json`; a missing file gives the defaults, an invalid one throws a readable error. */
export function readSettings(text: string | undefined): LibrarySettings {
  if (text === undefined) {
    return DEFAULT_SETTINGS;
  }

  const parsed = LibrarySettings.safeParse(JSON.parse(text));

  if (!parsed.success) {
    throw new Error(`library.json is invalid: ${parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')}`);
  }

  return parsed.data;
}

export function writeSettings(settings: LibrarySettings): string {
  return `${JSON.stringify(settings, null, 2)}\n`;
}
