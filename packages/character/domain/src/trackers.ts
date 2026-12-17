import type { ValueOf } from '@pioneer/shared/kernel';
import * as z from 'zod';

import { Boundary, UseCountKey } from './counted-resources';
import type { CountedMaximum } from './counted-resources';
import { ResourceCount } from './resource-count';

/** The most extra resources a character tracks: far above what a variant rule or a house rule adds. */
export const TRACKERS_MAX = 20;

/** The most a tracker holds: far above any variant's pool (Stamina at 20th level is well under it). */
export const TRACKER_VALUE_MAX = 999;

const LABEL_MAX = 60;

/** A tracker's id: a short slug, unique on the character (`stamina`, `resolve`, `vanberries`). */
export const TrackerId = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]{0,39}$/u, 'A tracker id is a lowercase slug of at most 40 characters')
  .brand<'TrackerId'>();

export type TrackerId = z.infer<typeof TrackerId>;

/** When a tracker comes back full on its own: Rest, daily preparations, start of session, or only by hand. */
export const TrackerReset = {
  Rest: 'rest',
  Day: 'day',
  Session: 'session',
  Manual: 'manual',
} as const;

export type TrackerReset = ValueOf<typeof TrackerReset>;

/**
 * An extra resource the player tracks in play (requirements, "extra tracked resources"): a pool with a maximum that
 * comes back on a boundary, such as Stamina from a variant rule, a house rule's resource, or the uses of an item whose
 * content does not carry a frequency. The definition is play state, set at the table; what is spent of it is kept with
 * the other counted uses (`tracker:<id>`), so spending, refunding and the restoring actions treat it like any other.
 */
export const TrackerSchema = z.strictObject({
  id: TrackerId,
  label: z.string().trim().min(1).max(LABEL_MAX),
  max: z.number().int().min(1).max(TRACKER_VALUE_MAX),
  resets: z.enum(TrackerReset).default(TrackerReset.Day),
});

export type Tracker = z.infer<typeof TrackerSchema>;

export const TrackersSchema = z
  .array(TrackerSchema)
  .max(TRACKERS_MAX)
  .refine((trackers) => new Set(trackers.map(({ id }) => id)).size === trackers.length, 'Tracker ids must be unique')
  .default([]);

const BOUNDARIES: Readonly<Record<TrackerReset, Boundary>> = {
  [TrackerReset.Rest]: Boundary.Rest,
  [TrackerReset.Day]: Boundary.Day,
  [TrackerReset.Session]: Boundary.Session,
  [TrackerReset.Manual]: Boundary.Manual,
};

/** The key what is spent of a tracker is counted under; `tracker:` cannot start any other use's key. */
export function trackerUseKey(id: TrackerId): UseCountKey {
  return UseCountKey.parse(`tracker:${id}`);
}

/** Each tracker's maximum and the boundary it comes back on, as counted uses. */
export function trackerMaxima(trackers: ReadonlyArray<Tracker>): ReadonlyMap<UseCountKey, CountedMaximum> {
  return new Map(
    trackers.map(({ id, max, resets }): [UseCountKey, CountedMaximum] => [
      trackerUseKey(id),
      { max: ResourceCount.parse(max), boundary: BOUNDARIES[resets] },
    ]),
  );
}
