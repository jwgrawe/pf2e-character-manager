import { describe, expect, test } from 'bun:test';

import { FocusPoints, SlotRank, SpellPreparation } from '@pioneer/rules/rule-elements';
import { ContentId, HitPoints, Slug, SpellRank } from '@pioneer/rules/sdk';

import { Boundary, heldCount, NO_COUNTED } from './counted-resources';
import type { CountedMaxima } from './counted-resources';
import { innateUseKey, innateUseMaxima } from './innate-uses';
import { applyPlayCommand, FRESH_PLAY, PlayCommandField, PlayStateSchema } from './play-state';
import type { PlayLimits, PlayState } from './play-state';
import { resourceMaxima } from './resources';
import { NO_ENVIRONMENT_GROUPS } from './environments';
import { NO_SHIELDS } from './shield-commands';
import { NO_STAFF } from './staff-limits';
import { TEST_SPEND } from './testing';
import { TrackerId, trackerMaxima, TrackerReset, TrackersSchema, trackerUseKey } from './trackers';
import type { Tracker } from './trackers';

const FEY_SPELL = ContentId.parse('00000000-0000-4000-8000-00000000f001');
const CANTRIP = ContentId.parse('00000000-0000-4000-8000-00000000f002');
const INNATE = Slug.parse('innate');

const ENTRIES = [
  {
    slug: INNATE,
    preparation: SpellPreparation.Innate,
    innateSpells: [
      { rank: SlotRank.Cantrip, spell: CANTRIP },
      { rank: SpellRank.parse(1), spell: FEY_SPELL },
      { rank: SpellRank.parse(2), spell: FEY_SPELL },
    ],
  },
  { slug: Slug.parse('wizard'), preparation: SpellPreparation.Prepared, innateSpells: [] },
] as const;

const STAMINA: Tracker = { id: TrackerId.parse('stamina'), label: 'Stamina', max: 12, resets: TrackerReset.Rest };
const BERRIES: Tracker = { id: TrackerId.parse('vanberries'), label: 'Vanberries', max: 3, resets: TrackerReset.Day };

function limits(counted: CountedMaxima): PlayLimits {
  return {
    hitPoints: HitPoints.parse(30),
    healing: HitPoints.parse(4),
    recovery: new Map(),
    resources: resourceMaxima(FocusPoints.parse(1)),
    counted,
    staff: NO_STAFF,
    valued: new Map(),
    effects: new Map(),
    environmentGroups: NO_ENVIRONMENT_GROUPS,
    shields: NO_SHIELDS,
    spend: TEST_SPEND,
  };
}

describe('innate spell uses', () => {
  test('each innate spell that is not a cantrip is counted once a day, per rank', () => {
    const maxima = innateUseMaxima(ENTRIES);

    expect([...maxima.keys()].map(String)).toEqual([
      `innate:innate:${FEY_SPELL}:1`,
      `innate:innate:${FEY_SPELL}:2`,
    ]);
    expect([...maxima.values()]).toEqual([
      { max: 1, boundary: Boundary.Day },
      { max: 1, boundary: Boundary.Day },
    ] as never);
  });

  test('a cast is spent, refused past the one a day, and back at daily preparations', () => {
    const key = innateUseKey(INNATE, FEY_SPELL, SpellRank.parse(1));
    const within = limits({ slots: new Map(), uses: innateUseMaxima(ENTRIES) });
    const cast = applyPlayCommand(FRESH_PLAY, { field: PlayCommandField.SpendUse, use: key }, within);

    expect(heldCount({ spent: cast.resources.uses, maxima: within.counted.uses, key })).toBe(0 as never);

    const again = applyPlayCommand(cast, { field: PlayCommandField.SpendUse, use: key }, within);
    expect(again.resources.uses[key]).toBe(1 as never);

    const rested = applyPlayCommand(again, { field: PlayCommandField.Rest }, within);
    expect(rested.resources.uses[key]).toBe(1 as never);

    const prepared = applyPlayCommand(rested, { field: PlayCommandField.DailyPreparations }, within);
    expect(prepared.resources.uses[key]).toBe(0 as never);
  });
});

describe('extra resources (trackers)', () => {
  test('play state keeps tracker definitions, and old play state reads with none', () => {
    expect(FRESH_PLAY.trackers).toEqual([]);
    const play = PlayStateSchema.parse({ trackers: [STAMINA] });

    expect(play.trackers).toEqual([STAMINA]);
    expect(PlayStateSchema.parse({ trackers: [{ id: 'resolve', label: 'Resolve', max: 2 }] }).trackers[0]?.resets).toBe(TrackerReset.Day);
  });

  test('ids are slugs and unique; the maximum is at least 1', () => {
    expect(TrackersSchema.safeParse([STAMINA, STAMINA]).success).toBe(false);
    expect(TrackersSchema.safeParse([{ ...STAMINA, id: 'Stamina!' }]).success).toBe(false);
    expect(TrackersSchema.safeParse([{ ...STAMINA, max: 0 }]).success).toBe(false);
  });

  test('a tracker is spent and refunded within its maximum, and comes back on its own boundary', () => {
    const counted: CountedMaxima = { slots: new Map(), uses: trackerMaxima([STAMINA, BERRIES]) };
    const within = limits(counted);
    const stamina = trackerUseKey(STAMINA.id);
    const berries = trackerUseKey(BERRIES.id);
    let play: PlayState = { ...FRESH_PLAY, trackers: [STAMINA, BERRIES] };

    for (let index = 0; index < 4; index += 1) {
      play = applyPlayCommand(play, { field: PlayCommandField.SpendUse, use: stamina }, within);
      play = applyPlayCommand(play, { field: PlayCommandField.SpendUse, use: berries }, within);
    }

    expect(play.resources.uses[stamina]).toBe(4 as never);
    expect(play.resources.uses[berries]).toBe(3 as never);

    play = applyPlayCommand(play, { field: PlayCommandField.RefundUse, use: berries }, within);
    expect(play.resources.uses[berries]).toBe(2 as never);

    const rested = applyPlayCommand(play, { field: PlayCommandField.Rest }, within);
    expect(rested.resources.uses[stamina]).toBe(0 as never);
    expect(rested.resources.uses[berries]).toBe(2 as never);

    const prepared = applyPlayCommand(rested, { field: PlayCommandField.DailyPreparations }, within);
    expect(prepared.resources.uses[berries]).toBe(0 as never);
  });

  test('a use with no tracker defined is left alone, never counted', () => {
    const key = trackerUseKey(TrackerId.parse('gone'));
    const play = applyPlayCommand(FRESH_PLAY, { field: PlayCommandField.SpendUse, use: key }, limits(NO_COUNTED));

    expect(play.resources.uses[key]).toBeUndefined();
  });
});
