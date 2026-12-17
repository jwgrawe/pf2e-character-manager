import {
  afterHitPointLoss,
  afterMaximumRise,
  characterStatisticInputs,
  characterStatistics,
  hitPointLossOf,
  isEffectCommand,
  isShiftCommand,
  isSpendCommand,
  maxHitPoints,
  mayRaiseMaxHitPoints,
  needsMaxHitPoints,
  slotContent,
} from '@pioneer/character/domain';
import type { Character, HitPointLoss, PlayCommand, PlayState } from '@pioneer/character/domain';
import type { ContentRegistry } from '@pioneer/rules/rule-elements';
import type { HitPoints } from '@pioneer/rules/sdk';
import { message, ValidationError } from '@pioneer/shared/kernel';

import { contentOfCharacter, variantRulesOfCharacter } from './character-content';
import type { CharacterContentSource } from './character-content';

/** What a maximum is worked out for. */
export interface HitPointsOf {
  readonly character: Character;
  readonly play: PlayState;
  /** The registry already read for the character, used instead of loading it again. */
  readonly registry?: ContentRegistry;
}

/** The maximum Hit Points the engine derives from the build and the server's content; undefined while the build has none. */
export async function maxHitPointsOf(
  source: CharacterContentSource,
  { character, play, registry: loaded }: HitPointsOf,
): Promise<HitPoints | undefined> {
  const registry = loaded ?? (await contentOfCharacter(source, character).registry());
  const variants = await variantRulesOfCharacter(source, character, registry);
  const slots = slotContent(registry, variants);
  const inputs = characterStatisticInputs(registry, character.document, { slots, variants });

  return maxHitPoints(characterStatistics({ ...character.document, play }, { registry, slots, inputs, variants }));
}

/** What the `LoseHitPoints` elements in play for `play` cost the character: in all, and what healing can't restore. */
async function hitPointLossIn(
  source: CharacterContentSource,
  { character, play, registry: loaded }: HitPointsOf,
): Promise<HitPointLoss> {
  const registry = loaded ?? (await contentOfCharacter(source, character).registry());
  const variants = await variantRulesOfCharacter(source, character, registry);
  const slots = slotContent(registry, variants);
  const inputs = characterStatisticInputs(registry, character.document, { slots, variants });

  return hitPointLossOf({ registry, slots, inputs, variants }, { ...character.document, play });
}

/** `after` with the Hit Points kept that an eased condition's rise in the maximum would give back (Drained). */
async function keepingHitPoints(
  source: CharacterContentSource,
  { character, before, after, max }: { character: Character; before: PlayState; after: PlayState; max: HitPoints },
): Promise<PlayState> {
  const was = await maxHitPointsOf(source, { character, play: before });

  return was === undefined ? after : afterMaximumRise(after, { before: was, after: max });
}

/** An edit `command` made to `before`, giving `after`. */
export interface HitPointEdit {
  readonly character: Character;
  readonly command: PlayCommand;
  readonly before: PlayState;
  readonly after: PlayState;
}

/** Whether `command` can put a `LoseHitPoints` element in play, or heal the character past what one makes unrecoverable. */
function mayLoseHitPoints(command: PlayCommand): boolean {
  return needsMaxHitPoints(command) || isEffectCommand(command) || isSpendCommand(command) || isShiftCommand(command);
}

/**
 * `after` with the Hit Points its `LoseHitPoints` elements cost that `before` did not (an effect applied), and with
 * the damage kept at what healing cannot restore. Left as it is when the edit cannot change either, or no element costs anything.
 */
export async function withHitPointLoss(
  source: CharacterContentSource,
  { character, command, before, after }: HitPointEdit,
): Promise<PlayState> {
  const healed = after.hp.damage < before.hp.damage;
  const eases = mayRaiseMaxHitPoints(command);

  const max =
    mayLoseHitPoints(command) || healed || eases ? await maxHitPointsOf(source, { character, play: after }) : undefined;

  if (max === undefined) {
    return after;
  }

  const kept = eases ? await keepingHitPoints(source, { character, before, after, max }) : after;

  const [was, now] = await Promise.all([
    hitPointLossIn(source, { character, play: before }),
    hitPointLossIn(source, { character, play: after }),
  ]);

  return afterHitPointLoss(kept, { before: was, after: now }, max);
}

/** `after` with its damage kept at what healing cannot restore, for an edit with no command (the turn cycle) that healed. */
export async function withHealingFloor(
  source: CharacterContentSource,
  { character, before, after }: Omit<HitPointEdit, 'command'>,
): Promise<PlayState> {
  if (after.hp.damage >= before.hp.damage) {
    return after;
  }

  const max = await maxHitPointsOf(source, { character, play: after });

  if (max === undefined) {
    return after;
  }

  const now = await hitPointLossIn(source, { character, play: after });

  return afterHitPointLoss(after, { before: now, after: now }, max);
}

/** The maximum Hit Points the engine derives from the build and the server's content; a character with none is refused. */
export async function derivedMaxHitPoints(
  source: CharacterContentSource,
  character: Character,
  play: PlayState,
): Promise<HitPoints> {
  const max = await maxHitPointsOf(source, { character, play });

  if (max === undefined) {
    throw new ValidationError([{ path: ['command'], message: message('character.validation.noMaxHitPoints') }]);
  }

  return max;
}
