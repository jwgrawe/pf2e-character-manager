import { ContentEntryFile } from '@pioneer/rules/rule-elements';
import type { ContentEntry } from '@pioneer/rules/rule-elements';
import * as z from 'zod';

const JsonModule = z.object({ default: z.unknown() });

/**
 * The entries of `content/packs/<pack>/<kind>.json`, validated by `ContentEntryFile`. The specifier is built at
 * runtime so the compiler never infers the file's type from its JSON (`resolveJsonModule`): that cost `tsc` seconds
 * and a gigabyte on the catalog, and Zod already checks the shape.
 */
export async function packEntries(pack: string, kind: string): Promise<ReadonlyArray<ContentEntry>> {
  const module = JsonModule.parse(await import(`@pioneer/content/packs/${pack}/${kind}.json`));

  return ContentEntryFile.parse(module.default);
}
