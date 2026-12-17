/**
 * Imports Pathbuilder exports through `PathbuilderImportService` over every official pack, and writes one result row
 * per export: the importer's own discrepancy report (AC, HP, Speed, saves, Perception, skills, class DC, spell DCs,
 * spell slots, Focus Points and ranks) plus a Strike comparison (attack bonus and damage) that the report does not do.
 *
 * Dev tool, not part of the app. Usage: bun tools/accuracy/pathbuilder-shard.ts <out.json> <export.json>...
 * `pathbuilder-run.ts` shards a fixture directory over several of these processes.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import {
  InMemoryCharacterRepository,
  InMemoryCharacterVariantRepository,
  PathbuilderImportService,
} from '@pioneer/character/application';
import {
  characterStatisticInputs,
  characterStatistics,
  characterStrikeRules,
  itemContent,
  slotContent,
} from '@pioneer/character/domain';
import type { PathbuilderFileJson } from '@pioneer/interop/pathbuilder';
import { contentCatalog } from '@pioneer/rules/catalog/official-packs';
import { deriveStrikes } from '@pioneer/rules/engine';
import { ContentRegistry } from '@pioneer/rules/rule-elements';
import { fixedClock, newId, UserId } from '@pioneer/shared/kernel';

import type { ShardResult, StrikeRow } from './summary';

const [out, ...files] = process.argv.slice(2);

if (out === undefined || files.length === 0) {
  console.error('usage: bun tools/accuracy/pathbuilder-shard.ts <out.json> <export.json>...');
  process.exit(2);
}

const registry = new ContentRegistry();
await Promise.all(contentCatalog.map(async (loader) => registry.load(loader)));

const actor = UserId.parse(newId());
const characters = new InMemoryCharacterRepository();
const variants = new InMemoryCharacterVariantRepository();
const service = new PathbuilderImportService(
  { characters, content: { registry: async () => registry }, variants },
  fixedClock('2026-12-17T10:00:00Z'),
);

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const STRIKING_DICE: Readonly<Record<string, number>> = { striking: 2, greaterStriking: 3, majorStriking: 4 };

const results: Array<ShardResult> = [];

for (const file of files) {
  const raw = JSON.parse(readFileSync(file, 'utf8')) as PathbuilderFileJson;
  const build = (raw as { build?: Record<string, unknown> }).build ?? {};
  const name = `${path.basename(path.dirname(file))}/${path.basename(file)}`;

  try {
    const { character, report } = await service.importPathbuilder(actor, raw);
    const enabledRows = await variants.listForCharacter(character.id);
    const enabledIds = new Set(enabledRows.map((row) => row.variantId));
    const variantEntries = registry.variantRules().filter((variant) => enabledIds.has(variant.id));
    const slots = slotContent(registry, variantEntries, true);

    // Pathbuilder doesn't say what's held, so hold every imported weapon, then derive Strikes.
    const items = itemContent(registry);
    const heldDocument = {
      ...character.document,
      inventory: {
        ...character.document.inventory,
        items: character.document.inventory.items.map((item) => {
          const entry = items.get(item.item);

          if (entry?.kind !== 'weapon') {
            return item;
          }

          const hands = (entry.data as { usage?: { hands?: string } }).usage?.hands === 'two' ? 2 : 1;

          return { ...item, carry: { state: 'held', hands } };
        }),
      },
    } as typeof character.document;
    const inputs = characterStatisticInputs(registry, heldDocument, { slots, variants: variantEntries });
    const statistics = characterStatistics(heldDocument, { registry, slots, inputs, variants: variantEntries });
    const failed = [...statistics.values()].filter((statistic) => !statistic.ok).map((s) => String(s.selector));
    const rules = characterStrikeRules({ registry, slots, inputs, variants: variantEntries }, heldDocument);
    const strikes = deriveStrikes(inputs.weapons ?? [], statistics, rules).map((strike) => ({
      name: items.get(strike.weapon.origin.entry as never)?.name ?? String(strike.weapon.slug),
      attack: strike.attack?.ok === true ? strike.attack.total : undefined,
      dice: strike.damage?.dice,
      die: strike.damage?.die,
      bonus: strike.damage?.bonus?.ok === true ? strike.damage.bonus.total : undefined,
    }));
    const weapons = (build['weapons'] as Array<Record<string, unknown>> | undefined) ?? [];
    const strikeRows: Array<StrikeRow> = weapons.map((weapon) => {
      const weaponName = String(weapon['name']);
      const match = strikes.find(
        (strike) =>
          strike.name.toLowerCase() === weaponName.toLowerCase() || slugify(strike.name) === slugify(weaponName),
      );

      return {
        weapon: weaponName,
        pathbuilder: {
          attack: Number(weapon['attack']),
          damage: `${STRIKING_DICE[String(weapon['str'])] ?? 1}${String(weapon['die'])}+${Number(weapon['damageBonus'])}`,
        },
        pioneer:
          match === undefined
            ? undefined
            : { attack: match.attack, damage: `${match.dice ?? '?'}${match.die ?? ''}+${match.bonus ?? '?'}` },
      };
    });

    results.push({
      file: name,
      class: String(build['class']),
      level: Number(build['level']),
      compared: report.discrepancies.compared,
      differences: report.discrepancies.differences.map((difference) => ({
        selector: String(difference.selector),
        kind: difference.kind,
        pathbuilder: String(difference.pathbuilder),
        pioneer: String(difference.pioneer),
      })),
      unmatched: report.unmatched.flatMap((group) => group.names.map((n) => `${group.kind}:${n.name} (${n.reason})`)),
      skillGaps: report.skillGaps.length,
      spellGaps: report.spellGaps.length,
      unplacedBoosts: report.unplacedBoosts.length,
      modifierDifferences: report.modifierDifferences.length,
      failedStatistics: failed,
      strikes: strikeRows,
    });
    console.error(
      `${name}: compared ${report.discrepancies.compared}, diffs ${report.discrepancies.differences.length}`,
    );
  } catch (error) {
    results.push({ file: name, error: String(error).slice(0, 500) });
    console.error(`${name}: ERROR ${String(error).slice(0, 200)}`);
  }
}

writeFileSync(out, JSON.stringify(results, null, 2));
