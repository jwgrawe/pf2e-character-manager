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
