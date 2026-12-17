/**
 * Campaign profiles (ADR 0012): the content a group of characters may use and the optional rules they play by. A
 * profile lives in the library's `library.json`; each character's file names its profile. Shared by the engine worker
 * (which works characters out under their profile) and the UI (which edits profiles). Pure: no I/O.
 */
import * as z from 'zod';

/** The optional rules a profile can switch on. Each is a variant rule of the core rules pack (GM Core). */
export const OPTIONAL_RULE_IDS = [
  'free-archetype',
  'automatic-bonus-progression',
  'proficiency-without-level',
  'gradual-attribute-boosts',
  'dual-class',
  'ancestry-paragon',
] as const;

export type OptionalRuleId = (typeof OPTIONAL_RULE_IDS)[number];

export interface OptionalRuleInfo {
  readonly id: OptionalRuleId;
  readonly name: string;
  /** The variant rule entry's slug in the core rules pack. */
  readonly variant: string;
  /** What it does, in a sentence. */
  readonly summary: string;
  /** Whether the app supports it end to end; an unsupported rule is shown disabled with `unsupported`. */
  readonly supported: boolean;
  readonly unsupported?: string;
}

/**
 * What each optional rule does, and whether it is supported. The engine (Pioneer) defines all six as variant rules
 * with their rule elements and structure; the tests in `optional-rules.test.ts` assert their numbers.
 */
export const OPTIONAL_RULES: ReadonlyArray<OptionalRuleInfo> = [
  {
    id: 'free-archetype',
    name: 'Free Archetype',
    variant: 'variant-rule:free-archetype',
    summary: 'An extra archetype feat at 2nd level and every even level after.',
    supported: true,
  },
  {
    id: 'automatic-bonus-progression',
    name: 'Automatic Bonus Progression',
    variant: 'variant-rule:automatic-bonus-progression',
    summary:
      'Potency, striking, resilient and perception bonuses come with level instead of runes; skill potency picks and an apex attribute boost at 17th.',
    supported: true,
  },
  {
    id: 'proficiency-without-level',
    name: 'Proficiency Without Level',
    variant: 'variant-rule:proficiency-without-level',
    summary: 'Proficiency bonuses leave out the level: trained +2, expert +4, master +6, legendary +8, untrained −2.',
    supported: true,
  },
  {
    id: 'gradual-attribute-boosts',
    name: 'Gradual Attribute Boosts',
    variant: 'variant-rule:gradual-attribute-boosts',
    summary: 'The four boosts of 5th, 10th, 15th and 20th level are taken one a level in the levels before.',
    supported: true,
  },
  {
    id: 'dual-class',
    name: 'Dual Class',
    variant: 'variant-rule:dual-class',
    summary: 'A second class beside the first, with its features, feats and proficiencies.',
    supported: true,
  },
  {
    id: 'ancestry-paragon',
    name: 'Ancestry Paragon',
    variant: 'variant-rule:ancestry-paragon',
    summary: 'An extra ancestry feat at 1st level and every even level.',
    supported: true,
  },
];

/** The core rules pack's variant rule that lets legacy (pre-Remaster, OGL) entries be picked. */
export const LEGACY_CONTENT_VARIANT = 'variant-rule:legacy-content';

export const ProfileId = z
  .string()
  .regex(/^[a-z0-9][a-z0-9-]{0,63}$/u, 'A profile id is lowercase letters, digits and dashes');

export const ProfileName = z.string().trim().min(1, 'A profile needs a name').max(80);

const OptionalRules = z.object({
  'free-archetype': z.boolean().default(false),
  'automatic-bonus-progression': z.boolean().default(false),
  'proficiency-without-level': z.boolean().default(false),
  'gradual-attribute-boosts': z.boolean().default(false),
  'dual-class': z.boolean().default(false),
  'ancestry-paragon': z.boolean().default(false),
});

export type OptionalRules = Readonly<Record<OptionalRuleId, boolean>>;

export const NO_OPTIONAL_RULES: OptionalRules = OptionalRules.parse({});

/** One campaign profile, as `library.json` keeps it. */
export const CampaignProfile = z.object({
  id: ProfileId,
  name: ProfileName,
  /** Official packs allowed (core rules are always loaded). */
  books: z.array(z.string()).default([]),
  /** Whether legacy (pre-Remaster, OGL) entries may be picked. Off by default. */
  legacyContent: z.boolean().default(false),
  /** Homebrew packs (from the library's `homebrew/` folder) allowed, by pack id. */
  homebrew: z.array(z.string()).default([]),
  /** Optional rules; all off by default. */
  rules: OptionalRules.default(NO_OPTIONAL_RULES),
  /** A locked profile refuses edits until it is unlocked. */
  locked: z.boolean().default(false),
  /** House rules and other notes, free text. */
  notes: z.string().max(20_000).default(''),
});

export type CampaignProfile = z.infer<typeof CampaignProfile>;

/** The id of the profile every library starts with and existing characters migrate into. */
export const DEFAULT_PROFILE_ID = 'default';

/** A new profile with nothing optional on. */
export function newProfile(id: string, name: string, books: ReadonlyArray<string>): CampaignProfile {
  return CampaignProfile.parse({ id, name, books: [...books] });
}

/** The variant rule slugs a profile puts in force: its optional rules, and legacy content when allowed. */
export function profileVariantSlugs(profile: Pick<CampaignProfile, 'rules' | 'legacyContent'>): Array<string> {
  return [
    ...OPTIONAL_RULES.filter((rule) => rule.supported && profile.rules[rule.id]).map((rule) => rule.variant),
    ...(profile.legacyContent ? [LEGACY_CONTENT_VARIANT] : []),
  ];
}

/** The optional rules a profile has on that the app cannot apply: reported, never ignored silently. */
export function unsupportedRulesOn(profile: Pick<CampaignProfile, 'rules'>): Array<OptionalRuleInfo> {
  return OPTIONAL_RULES.filter((rule) => !rule.supported && profile.rules[rule.id]);
}

/** A short id for a new profile from its name, unique against `taken`. */
export function profileIdFor(name: string, taken: ReadonlySet<string>): string {
  const slug =
    name
      .normalize('NFKD')
      .replaceAll(/[\u0300-\u036f]/gu, '')
      .toLowerCase()
      .replaceAll(/[^a-z0-9]+/gu, '-')
      .replaceAll(/^-+|-+$/gu, '')
      .slice(0, 48) || 'profile';
  let candidate = slug;

  for (let counter = 2; taken.has(candidate); counter += 1) {
    candidate = `${slug}-${counter}`;
  }

  return candidate;
}

/** Whether two profiles allow the same content and rules (name, notes and the lock aside). */
export function sameRules(left: CampaignProfile, right: CampaignProfile): boolean {
  const sorted = (values: ReadonlyArray<string>): string => [...values].toSorted().join(',');

  return (
    sorted(left.books) === sorted(right.books) &&
    sorted(left.homebrew) === sorted(right.homebrew) &&
    left.legacyContent === right.legacyContent &&
    OPTIONAL_RULE_IDS.every((id) => left.rules[id] === right.rules[id])
  );
}
