/* The homebrew packs under `content/packs/<pack>/`: `pack.json` plus one `<kind>.json` per kind, read lazily. */

import { pack } from './pack-loader';

export async function evergreenPack() {
  return pack(import('@pioneer/content/packs/evergreen/pack.json'), [
    import('@pioneer/content/packs/evergreen/effect.json'),
  ]);
}
