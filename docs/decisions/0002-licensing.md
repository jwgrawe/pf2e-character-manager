# 0002: MIT for code; game content licensed separately

- **Status:** Accepted, 2026-12-17

## Context

The owner prefers MIT wherever possible, and accepts GPL-3.0 only where it is unavoidable. The app is private for now, but may be published so others can benefit.

## Decision

1. **Code** is MIT.
2. **Copied code:**
   - We do **not** copy code from GPL projects, Wanderer's Guide in particular. They may be read as design references only.
   - Apache-2.0 code (Foundry pf2e, Open Character Format) and MIT code (Pioneer, Pathmuncher, Runehall) may be reused. Their licence and attribution must be kept, and Apache-2.0 NOTICE requirements honoured.
   - Code with **no licence** (Hearthbook, Heroes Heaven and others) is all rights reserved: read only, never copied.
3. **Game content** is kept apart from code. It carries its own licence notices (ORC, OGL 1.0a, Paizo Community Use Policy); see [CONTENT-LICENSES.md](../../CONTENT-LICENSES.md).
4. **Distribution:** the app must stay free if it is ever distributed, because the Paizo Community Use Policy requires it.
5. **Publishing:** if the app is published, prefer generating content on the user's machine from a pinned upstream release over committing large converted content to the repository.

## Consequences

- Wanderer's Guide's `operations` data is effectively GPL, so it is never bundled. It may be used during development only, to diff our output and spot gaps; fixes come from the rules text.
- Every content pack records its source books and licence, so notices can be generated automatically.
