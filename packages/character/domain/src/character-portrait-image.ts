/* oxlint-disable pioneer/no-primitive-domain-types -- reads the first bytes of an image file as text and numbers, which are not domain values */
import { Version } from '@pioneer/shared/kernel';
import * as z from 'zod';

import type { CharacterId } from './character-fields';

/** The most bytes the full portrait takes: a 256 px square WebP. */
export const PORTRAIT_FULL_MAX_BYTES = 65_536;

/** The most bytes the thumbnail takes: a 64 px square WebP. */
export const PORTRAIT_THUMB_MAX_BYTES = 8192;

const BASE64_BYTES_PER_GROUP = 3;
const BASE64_CHARS_PER_GROUP = 4;

/** The longest base64 text a file of `bytes` encodes to. */
function base64LengthOf(bytes: number): number {
  return Math.ceil(bytes / BASE64_BYTES_PER_GROUP) * BASE64_CHARS_PER_GROUP;
}

/** Which of a character's two stored images is meant. */
export const PortraitVariant = {
  /** The portrait at the size the sheet shows it. */
  Full: 'full',
  /** The small copy lists show. */
  Thumb: 'thumb',
} as const;

export type PortraitVariant = (typeof PortraitVariant)[keyof typeof PortraitVariant];

/** Base64 characters that hold the twelve bytes of a WebP header: `RIFF`, the size, `WEBP`. */
const WEBP_HEADER_CHARS = 16;
const RIFF = 'RIFF';
const WEBP = 'WEBP';
const RIFF_END = 4;
const WEBP_START = 8;
const WEBP_END = 12;

/** Whether the base64 text starts like a WebP file. */
export function isWebp(base64: string): boolean {
  try {
    const header = atob(base64.slice(0, WEBP_HEADER_CHARS));

    return header.slice(0, RIFF_END) === RIFF && header.slice(WEBP_START, WEBP_END) === WEBP;
  } catch {
    return false;
  }
}

/** A WebP file as base64 with no `data:` prefix, no larger than `maxBytes`. */
function webpOfAtMost(maxBytes: number): z.ZodBase64 {
  return z.base64().max(base64LengthOf(maxBytes));
}

/** The full portrait: a WebP of at most `PORTRAIT_FULL_MAX_BYTES`, as base64. */
export const PortraitFull = webpOfAtMost(PORTRAIT_FULL_MAX_BYTES)
  .refine(isWebp, { error: 'A portrait is a WebP image' })
  .brand<'PortraitFull'>();

export type PortraitFull = z.infer<typeof PortraitFull>;

/** The thumbnail: a WebP of at most `PORTRAIT_THUMB_MAX_BYTES`, as base64. */
export const PortraitThumb = webpOfAtMost(PORTRAIT_THUMB_MAX_BYTES)
  .refine(isWebp, { error: 'A portrait thumbnail is a WebP image' })
  .brand<'PortraitThumb'>();

export type PortraitThumb = z.infer<typeof PortraitThumb>;

/** When a portrait was uploaded, in milliseconds since the epoch: the character document's mark that it has one. */
export const PortraitStamp = z.int().positive().brand<'PortraitStamp'>();

export type PortraitStamp = z.infer<typeof PortraitStamp>;

/** Both images of one portrait, as the upload sends them, and the version of the character the client last saw. */
export const SetPortraitBody = z.object({ expectedVersion: Version, full: PortraitFull, thumb: PortraitThumb });

export type SetPortraitBody = z.infer<typeof SetPortraitBody>;

/** The version of the character the client last saw, in the query of the request that removes the portrait. */
export const RemovePortraitQuery = z.object({ expectedVersion: z.coerce.number().pipe(Version) });

export type RemovePortraitQuery = z.output<typeof RemovePortraitQuery>;

/** The path, under the API's base, of a character's portrait image; the stamp makes a new upload a new address. */
export function portraitPath(id: CharacterId, variant: PortraitVariant, stamp: PortraitStamp): string {
  return `/characters/${id}/portrait/${variant}?v=${stamp}`;
}
