/**
 * Writes the characters the profiles end-to-end test imports: `count` generated characters (seeds 1…count, the
 * roles in turn) at levels spread from 1 to 20, so the impact check has real work. Their later choices stay open.
 * Usage: `bun e2e/make-profiles-fixture.ts <out dir> [count]`
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { DEFAULT_BOOKS } from '../src/engine/content-index';
import { DesktopEngine } from '../src/engine/desktop-engine';
import { newProfile } from '../src/engine/profile';
import { catalogFetcher } from '../src/engine/testing/catalog-fetcher';

const out = process.argv[2] ?? 'profiles-fixture';
const count = Number.parseInt(process.argv[3] ?? '8', 10);
const ROLES = ['melee', 'spellcaster', 'ranged', 'healer', 'tank'];
const LEVELS = [1, 3, 5, 7, 9, 12, 15, 20];

const engine = new DesktopEngine(catalogFetcher);
await engine.configure({ profiles: [newProfile('default', 'Default', DEFAULT_BOOKS)], defaultProfile: 'default', homebrew: [] });
await mkdir(out, { recursive: true });
const names = new Set<string>();

for (let index = 0; index < count; index += 1) {
  const request = { seed: index + 1, role: ROLES[index % ROLES.length] ?? 'melee' };
  let { summary } = await engine.generate(request);

  // The generator's names repeat; the test finds characters by name.
  if (names.has(summary.name)) {
    await engine.discard(summary.id);
    ({ summary } = await engine.generate({ ...request, name: `${summary.name} ${index + 1}` }));
  }

  names.add(summary.name);
  await engine.edit(summary.id, { field: 'level', value: LEVELS[index % LEVELS.length] ?? 1 } as never);
  const file = path.join(out, `${String(index + 1).padStart(2, '0')}.json`);
  await writeFile(file, await engine.fileText(summary.id));
  console.log(`Wrote ${file}: ${summary.name}, ${summary.ancestry ?? '?'} ${summary.className ?? '?'}, level ${LEVELS[index % LEVELS.length] ?? 1}`);
}
