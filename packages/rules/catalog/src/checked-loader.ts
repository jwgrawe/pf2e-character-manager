import { contentPackFromContents } from '@pioneer/rules/rule-elements';
import type { ContentPack, ContentPackLoader, PackContents, PackContentsLoader } from '@pioneer/rules/rule-elements';
import { PackId } from '@pioneer/rules/sdk';

import { bookRegistry } from './book-registry';
import { checkPackSources } from './source-check';

/**
 * A loader whose pack must also pass the registry source checks, so a wrongly sourced entry fails to load. The pack
 * files never change while the process runs, so it reads and checks them once: Player Core alone takes seconds.
 */
export function checkedLoader(id: string, load: () => Promise<PackContents>): PackContentsLoader {
  let checked: Promise<PackContents> | undefined = undefined;

  const loadChecked = async (): Promise<PackContents> => {
    const contents = await load();
    checkPackSources(contentPackFromContents(contents), bookRegistry);

    return contents;
  };

  return {
    id: PackId.parse(id),
    load: async () => {
      checked ??= loadChecked();

      return checked;
    },
  };
}

/** `load`'s pack as a `ContentPack`, built once: a pack's definitions never change while the process runs. */
export function packLoader({ id, load }: PackContentsLoader): ContentPackLoader {
  let pack: Promise<ContentPack> | undefined = undefined;
  const build = async (): Promise<ContentPack> => contentPackFromContents(await load());

  return {
    id,
    load: async () => {
      pack ??= build();

      return pack;
    },
  };
}
