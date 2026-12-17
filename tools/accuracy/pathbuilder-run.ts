/**
 * Pathbuilder accuracy harness: imports every Pathbuilder export under the given directories, compares the engine's
 * numbers with Pathbuilder's, and prints per-statistic agreement.
 *
 * Dev tool, not part of the app. Usage:
 *   bun tools/accuracy/pathbuilder-run.ts [--shards N] [--out results.json] <dir-or-file>...
 * The pathmuncher fixtures (MIT) are a good corpus: <pathmuncher>/tests/fixtures/pathbuilder.
 */
import { mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { renderSummary, type ShardResult, summarize } from './summary';

const args = process.argv.slice(2);
let shards = 3;
let out: string | undefined;
const inputs: Array<string> = [];

for (let index = 0; index < args.length; index++) {
  const arg = args[index]!;

  if (arg === '--shards') {
    shards = Number(args[++index]);
  } else if (arg === '--out') {
    out = args[++index];
  } else {
    inputs.push(arg);
  }
}

if (inputs.length === 0 || !Number.isInteger(shards) || shards < 1) {
  console.error('usage: bun tools/accuracy/pathbuilder-run.ts [--shards N] [--out results.json] <dir-or-file>...');
  process.exit(2);
}

function exports(target: string): Array<string> {
  if (statSync(target).isFile()) {
    return target.endsWith('.json') ? [target] : [];
  }

  return readdirSync(target)
    .sort()
    .flatMap((name) => exports(path.join(target, name)));
}

const files = inputs.flatMap(exports);
const scratch = mkdtempSync(path.join(tmpdir(), 'pb-accuracy-'));
const shardScript = path.join(import.meta.dir, 'pathbuilder-shard.ts');
const groups = Array.from({ length: shards }, (_, shard) => files.filter((_, index) => index % shards === shard));
const outputs = groups.map((_, shard) => path.join(scratch, `shard-${shard}.json`));

const exitCodes = await Promise.all(
  groups.map(async (group, shard) => {
    if (group.length === 0) {
      writeFileSync(outputs[shard]!, '[]');

      return 0;
    }

    const child = Bun.spawn(['bun', shardScript, outputs[shard]!, ...group], { stdout: 'inherit', stderr: 'ignore' });

    return child.exited;
  }),
);

if (exitCodes.some((code) => code !== 0)) {
  console.error(`a shard failed: exit codes ${exitCodes.join(', ')}`);
  process.exit(1);
}

const rows = outputs.flatMap((file) => JSON.parse(readFileSync(file, 'utf8')) as Array<ShardResult>);

if (out !== undefined) {
  writeFileSync(out, JSON.stringify(rows, null, 2));
}

console.log(renderSummary(summarize(rows)));
