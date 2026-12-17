import { describe, expect, test } from 'bun:test';

import { ContentEntryFile } from '@pioneer/rules/rule-elements';
import type { ContentEntry } from '@pioneer/rules/rule-elements';
import { ContentKind } from '@pioneer/rules/sdk';

import { RUNES } from './property-rune-gaps';

const PACKS_DIR = `${import.meta.dir}/../../../../content/packs`;

/** Every effect in the committed packs, by id. */
async function loadEffects(): Promise<ReadonlyMap<string, ContentEntry>> {
  const scanned = await Array.fromAsync(new Bun.Glob('*/effect.json').scan(PACKS_DIR));

  const packs = await Promise.all(
    scanned.map(async (file) => ContentEntryFile.parse(await Bun.file(`${PACKS_DIR}/${file}`).json())),
  );

  return new Map(packs.flat().map((entry) => [entry.id, entry]));
}

const EFFECTS = await loadEffects();

interface Listed {
  readonly rune: string;
  readonly activation: string;
  readonly effect: string | undefined;
  readonly unapplied: boolean;
}

/** Every activation of every rune, with what it applies. */
const ACTIVATIONS: ReadonlyArray<Listed> = RUNES.flatMap((entry) =>
  entry.kind === ContentKind.Rune
    ? (entry.data.activations ?? []).map(({ slug, effect, unapplied }) => ({
        rune: entry.slug,
        activation: slug,
        effect,
        unapplied: unapplied === true,
      }))
    : [],
);

describe('rune activations', () => {
  test('each one applies an effect or is recorded as a gap', () => {
    const neither = ACTIVATIONS.filter(({ effect, unapplied }) => effect === undefined && !unapplied);

    expect(neither).toStrictEqual([]);
  });

  test('the effects they apply are in the packs', () => {
    const missing = ACTIVATIONS.filter(({ effect }) => effect !== undefined && !EFFECTS.has(effect));

    expect(missing).toStrictEqual([]);
  });

  test('Go Invisible grants a condition and Take to the Skies changes the fly Speed', () => {
    const applied = ACTIVATIONS.flatMap(({ rune, effect }) =>
      effect === undefined ? [] : [{ rune, rules: EFFECTS.get(effect)?.rules.map(({ key }) => key) }],
    );

    expect(applied).toStrictEqual([
      { rune: 'rune:invisibility-greater', rules: ['GrantItem'] },
      { rune: 'rune:invisibility', rules: ['GrantItem'] },
      { rune: 'rune:invisibility-greater', rules: ['GrantItem'] },
      { rune: 'rune:winged', rules: ['Change'] },
      { rune: 'rune:winged-greater', rules: ['Change'] },
    ]);
  });
});
