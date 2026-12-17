/**
 * Compiles a homebrew source directory to a pack (docs/homebrew-format.md).
 *
 *   bun packages/interop/homebrew/src/cli.ts <source-directory> [<output-directory>]
 *
 * Loads the core rules and the official packs the sources reference, compiles and checks the pack, prints every
 * problem with its file, entry and path, and exits 1 if there is any. With an output directory, writes `pack.json`
 * and one `<kind>.json` per kind there. The output is build output: never commit it.
 */
import { compileHomebrew, formatProblem } from './compile-homebrew';
import { officialContent, readHomebrewSource, referencedPacks, writeCompiledPack } from './node';

const [sourceDirectory, outputDirectory] = process.argv.slice(2);

if (sourceDirectory === undefined) {
  console.error('usage: bun packages/interop/homebrew/src/cli.ts <source-directory> [<output-directory>]');
  process.exit(2);
}

const source = await readHomebrewSource(sourceDirectory);
const packs = referencedPacks(source);
const result = compileHomebrew(source, await officialContent(packs));

if (!result.ok) {
  for (const problem of result.problems) {
    console.error(formatProblem(problem));
  }

  console.error(`${result.problems.length} problem(s); nothing written.`);
  process.exit(1);
}

const counts = Object.entries(result.files)
  .filter(([name]) => name !== 'pack.json')
  .map(([name, entries]) => `${name.replace(/\.json$/u, '')} ${Array.isArray(entries) ? entries.length : 0}`);

console.log(`${result.pack.id}: ${counts.join(', ')} (checked against ${packs.join(', ')})`);

if (outputDirectory !== undefined) {
  await writeCompiledPack(result, outputDirectory);
  console.log(`written to ${outputDirectory}`);
}
