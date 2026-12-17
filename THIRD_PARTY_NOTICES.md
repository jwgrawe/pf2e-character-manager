# Third-party notices

## Pioneer (rules engine, content pipeline and converted content packs)

- **Upstream:** https://github.com/DavidDudson/pioneer
- **Vendored commit:** `175ac4916a5bb243e5ab1e9f24db05b57936d587` (2026-12-16)
- **Vendored paths:** `packages/` (shared, rules, character, interop), `tools/content-import/` and `content/`.
- **Modified:** yes. Pioneer is extracted from its Nx monorepo into plain Bun workspaces, and maintained here as a fork from that commit onward. See `git log` for later changes.
- **Content:** the content packs in `content/` are *not* covered by the MIT licence below. See [content/NOTICE.md](content/NOTICE.md) and [CONTENT-LICENSES.md](CONTENT-LICENSES.md).

Pioneer's code licence:

```
MIT License

Copyright (c) 2026 David Dudson

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

* The MIT License covers Pioneer's source code only. Content owned by Paizo
  Inc. (game rules text, names, setting, trademarks) is not covered by this
  licence; it is used under Paizo's Community Use Policy and, for remastered
  mechanics, the ORC License. See NOTICE.md.
```

## Open Character Format (development-only reference oracle)

- **Upstream:** https://github.com/pixelqueue/opencharacter (https://opencharacterformat.org)
- **Used by:** `tools/oracle/` only, as npm `devDependencies`. These packages are a test reference: they are never imported by `apps/`, never bundled and never shipped with the application.
- **Packages:**
  - `@opencharacter/engine` 0.4.1: Apache-2.0.
  - `@opencharacter/spec` 0.4.1 (a dependency of the engine): Apache-2.0.
  - `@opencharacter/orc-2e` 0.4.1: the ORC License (see below).
- **Vendored files:** `tools/oracle/characters/ocf-examples/orc-*.yaml`, 17 example characters copied unmodified from the repository's `examples/characters/` at commit `1e3d85410e5d525e892564a610fbd3eac4f6753f` (2026-12-09). Apache-2.0, © the Open Character Format contributors. The licence text is at https://www.apache.org/licenses/LICENSE-2.0.
- **Modified:** no. The engine is used unpatched; `tools/oracle/ocf-sheet.ts` documents which engine paths it avoids instead.

The `orc-2e` pack's notices, as its LICENSE requires (ORC License, Article III):

```
ORC Notice: This product is licensed under the ORC License located at the
Library of Congress at TX 9-307-067 and available online at various locations
including paizo.com/orclicense, azoralaw.com/orclicense, and others. All
warranties are disclaimed as set forth therein.

Attribution: This product is based on the following Licensed Material:
Pathfinder Player Core © 2023 Paizo Inc.; Pathfinder GM Core © 2023 Paizo Inc.;
Pathfinder Player Core 2 © 2024, Paizo Inc. (full author lists in the pack's
LICENSE). Open Character Format, orc-2e pack, © 2026 the Open Character Format
contributors.

Reserved Material: Reserved Material elements in this product include all
elements designated as Reserved Material under the ORC License.

Expressly Designated Licensed Material: This product contains no Expressly
Designated Licensed Material.

Pathfinder and Paizo are trademarks of Paizo Inc. This pack is not affiliated
with or endorsed by Paizo Inc.
```
