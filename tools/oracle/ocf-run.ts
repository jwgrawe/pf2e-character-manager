/**
 * Runs the OCF oracle over every character in `characters/` and prints the Markdown report.
 *
 *   bun tools/oracle/ocf-run.ts [<folder>/<name>...]
 */
import { officialRegistry } from '@pioneer/character/domain/testing';

import { characterFiles, compareCharacter, report } from './oracle';

const wanted = process.argv.slice(2);
const registry = await officialRegistry();
const names = wanted.length === 0 ? characterFiles() : wanted;

console.log(report(names.map((name) => compareCharacter(registry, name))));
