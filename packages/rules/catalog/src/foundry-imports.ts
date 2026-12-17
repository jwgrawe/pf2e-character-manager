import { BookId, PackId } from '@pioneer/rules/sdk';

/**
 * The official packs imported once from the Foundry pf2e system and the release each came from (ADR-0031), for the
 * Legal page and NOTICE.md. The pin itself lives in `content/import/<pack>.json` beside the import's backlog, which is
 * never bundled, so the release is repeated here; a test keeps the two in step.
 */
export interface FoundryImport {
  readonly pack: PackId;
  /** The book the pack holds, whose title names it. */
  readonly book: BookId;
  /** The foundryvtt/pf2e release tag the pack was imported from. */
  readonly release: string;
}

/**
 * A pack that holds one book of the same id, imported at the one pinned release. Built by a function rather than as
 * a literal per pack: the Angular compiler gave up (TS2859) reducing a union of this many branded object literals.
 */
function imported(id: string): FoundryImport {
  return { pack: PackId.parse(id), book: BookId.parse(id), release: 'pf2e-8.6.0' };
}

export const FOUNDRY_IMPORTS: ReadonlyArray<FoundryImport> = [
  imported('player-core'),
  imported('player-core-2'),
  imported('divine-mysteries'),
  imported('treasure-vault'),
  imported('gm-core'),
  imported('monster-core'),
  imported('monster-core-2'),
  imported('npc-core'),
  imported('howl-of-the-wild'),
  imported('war-of-immortals'),
  imported('mwangi-expanse'),
  imported('secrets-of-magic'),
  imported('rage-of-elements'),
  imported('tian-xia-character-guide'),
  imported('dark-archive-remastered'),
  imported('character-guide'),
  imported('impossible-lands'),
  imported('ancestry-guide'),
  imported('core-rulebook'),
  imported('advanced-players-guide'),
  imported('book-of-the-dead'),
  imported('knights-of-lastwall'),
  imported('absalom-city-of-lost-omens'),
  imported('the-grand-bazaar'),
  imported('gamemastery-guide'),
  imported('dark-archive'),
  imported('bestiary-1'),
  imported('bestiary-2'),
  imported('bestiary-3'),
  imported('the-show-must-go-on'),
  imported('impossible-magic'),
  imported('guns-and-gears'),
  imported('battlecry'),
  imported('cheliax-infernal-inheritance'),
  imported('rival-academies'),
  imported('shining-kingdoms'),
  imported('draconic-codex'),
  imported('hellfire-dispatches'),
  imported('high-seas'),
  imported('season-of-ghosts'),
  imported('hellbreakers'),
  imported('gatewalkers'),
  imported('myth-speakers'),
  imported('revenge-of-the-runelords'),
  imported('secrets-of-the-unlit-star'),
  imported('troubles-in-grayce'),
  imported('hells-destiny'),
  imported('bastion-of-blasphemies'),
  imported('the-dead-gods-hand'),
  imported('wardens-of-wildwood'),
  imported('curtain-call'),
  imported('triumph-of-the-tusk'),
  imported('spore-war'),
  imported('shades-of-blood'),
  imported('prey-for-death'),
  imported('claws-of-the-tyrant'),
  imported('clockwork-mystery'),
  imported('tian-xia-world-guide'),
  imported('foolish-housekeeping'),
];

/** The release's page on GitHub. */
export function foundryReleaseUrl({ release }: FoundryImport): string {
  return `https://github.com/foundryvtt/pf2e/releases/tag/${release}`;
}
