/**
 * Every difference the OCF oracle has found, by `<character>/<value>`, with its verdict: `ours` (a bug of ours, not
 * yet fixed: each is in docs/engine-backlog.md), `ocf` (OCF reads the rules wrong), `model` (the two engines model the
 * rule differently and both are defensible) or `build` (the translated character is not the same build: a pick our
 * packs offer differently). A fixed bug of ours leaves this file with its fix.
 */
export const Verdict = {
  Ours: 'ours',
  Ocf: 'ocf',
  Model: 'model',
  Build: 'build',
} as const;

export type Verdict = (typeof Verdict)[keyof typeof Verdict];

export interface Triage {
  readonly verdict: Verdict;
  readonly why: string;
}

export const TRIAGE: Readonly<Record<string, Triage>> = {
  'golden/valeros12/skill:intimidation': {
    verdict: Verdict.Ocf,
    why: "Skilled Human makes him expert at 5 and his skill increase at 11 raises that to master (Player Core: an increase raises the rank by one); OCF counts increases from trained and keeps the heritage's expert as a floor, so it stops at expert.",
  },
  'ocf-examples/orc-aldric/skill:diplomacy': {
    verdict: Verdict.Build,
    why: "OCF's champion swears to a deity of his own making, whose divine skill (Diplomacy) trains him; our champion takes his tenets from a deity entry and the translation has none to pick.",
  },
  'ocf-examples/orc-bramble/skill:athletics': {
    verdict: Verdict.Model,
    why: 'A druid is trained in 2 + Intelligence more skills; with Intelligence -1 that is 1 (Player Core states no floor), OCF floors the Intelligence term at 0 and gives 2.',
  },
  'ocf-examples/orc-bramble/skill:lore:forest': {
    verdict: Verdict.Ours,
    why: "Player Core's Scout trains a Lore for one terrain; our scout background has no such choice (Foundry carries none), so Forest Lore cannot be picked. Backlog.",
  },
  'ocf-examples/orc-corvin/skill:deception': {
    verdict: Verdict.Ours,
    why: "Clever Improviser grants Untrained Improvisation (level - 1 to untrained checks at 5th and 6th); our Untrained Improvisation has no rule, as Foundry's proficiency-typed modifier with a clamp formula is still in the import backlog.",
  },
  'ocf-examples/orc-corvin/skill:nature': {
    verdict: Verdict.Ours,
    why: "Clever Improviser grants Untrained Improvisation (level - 1 to untrained checks at 5th and 6th); our Untrained Improvisation has no rule, as Foundry's proficiency-typed modifier with a clamp formula is still in the import backlog.",
  },
  'ocf-examples/orc-corvin/skill:occultism': {
    verdict: Verdict.Ours,
    why: "Clever Improviser grants Untrained Improvisation (level - 1 to untrained checks at 5th and 6th); our Untrained Improvisation has no rule, as Foundry's proficiency-typed modifier with a clamp formula is still in the import backlog.",
  },
  'ocf-examples/orc-corvin/skill:performance': {
    verdict: Verdict.Ours,
    why: "Clever Improviser grants Untrained Improvisation (level - 1 to untrained checks at 5th and 6th); our Untrained Improvisation has no rule, as Foundry's proficiency-typed modifier with a clamp formula is still in the import backlog.",
  },
  'ocf-examples/orc-corvin/skill:religion': {
    verdict: Verdict.Ours,
    why: "Clever Improviser grants Untrained Improvisation (level - 1 to untrained checks at 5th and 6th); our Untrained Improvisation has no rule, as Foundry's proficiency-typed modifier with a clamp formula is still in the import backlog.",
  },
  'ocf-examples/orc-corvin/skill:stealth': {
    verdict: Verdict.Ours,
    why: "Clever Improviser grants Untrained Improvisation (level - 1 to untrained checks at 5th and 6th); our Untrained Improvisation has no rule, as Foundry's proficiency-typed modifier with a clamp formula is still in the import backlog.",
  },
  'ocf-examples/orc-corvin/skill:thievery': {
    verdict: Verdict.Ours,
    why: "Clever Improviser grants Untrained Improvisation (level - 1 to untrained checks at 5th and 6th); our Untrained Improvisation has no rule, as Foundry's proficiency-typed modifier with a clamp formula is still in the import backlog.",
  },
  'ocf-examples/orc-fenn/skill:society': {
    verdict: Verdict.Ours,
    why: "Ancestral Longevity trains a skill of the day's choice; our entry has no rule (Foundry's RollOption suboptions and ActiveEffectLike are in the backlog), so the slot offers nothing.",
  },
  'ocf-examples/orc-ines/strike:dagger:damage': {
    verdict: Verdict.Ocf,
    why: "OCF adds the swashbuckler's Precise Strike (+2 precision) to every agile or finesse melee Strike; Player Core 2 gives it only while she has panache, which our Strike leaves to the panache toggle.",
  },
  'ocf-examples/orc-ines/strike:fist:damage': {
    verdict: Verdict.Ocf,
    why: "OCF adds the swashbuckler's Precise Strike (+2 precision) to every agile or finesse melee Strike; Player Core 2 gives it only while she has panache, which our Strike leaves to the panache toggle.",
  },
  'ocf-examples/orc-ines/strike:rapier:damage': {
    verdict: Verdict.Ocf,
    why: "OCF adds the swashbuckler's Precise Strike (+2 precision) to every agile or finesse melee Strike; Player Core 2 gives it only while she has panache, which our Strike leaves to the panache toggle.",
  },
  'ocf-examples/orc-oriel/skill:medicine': {
    verdict: Verdict.Build,
    why: "The cleric's deity (OCF's own, with Medicine as divine skill) has no counterpart the translation can pick, so neither the divine skill nor Healing Hands through Natural Ambition is placed.",
  },
  'ocf-examples/orc-ren/strike:fist:damage': {
    verdict: Verdict.Ours,
    why: 'Powerful Fist raises the fist to 1d6 with an ItemAlteration on damage-dice-faces, which our item alterations cannot express (die sizes are no item number). Backlog.',
  },
};
