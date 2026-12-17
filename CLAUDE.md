# Working on this repository

A desktop Pathfinder 2e (Remastered) character builder and manager with homebrew support. Read [docs/requirements.md](docs/requirements.md) and [docs/decisions/](docs/decisions/) before making structural changes.

## Licensing rules (strict)

- Our code is **MIT**.
- **Never copy code or data from GPL projects**, in particular Wanderer's Guide. Reading them for design ideas is fine.
- Never copy from repositories without a licence (for example Hearthbook and Heroes Heaven).
- MIT or Apache-2.0 code may be reused. Keep its licence header and add attribution to `THIRD_PARTY_NOTICES.md`.
- Game content is not MIT. Every content pack must carry source and licence metadata (ORC / OGL / Community Use). See [CONTENT-LICENSES.md](CONTENT-LICENSES.md).
- No Paizo artwork. Strip image paths from converted Foundry data.

## Engineering conventions

- **TypeScript:** strict mode. No `any` without a comment explaining why.
- **Validation:** zod schemas for all content and character files.
- **The engine is pure.** It has no I/O, no DOM and no Tauri APIs; it computes the sheet from content, the character file and variant settings. Storage sits behind an adapter interface.
- **Every derived number** carries a breakdown of its sources.
- **No silent failure.** Unknown targets, unresolved references and unsupported effects are reported as validation issues, never ignored.
- **Tests:**
  - Vitest.
  - Golden characters with fully asserted numbers.
  - The homebrew test cases in [docs/homebrew-test-cases.md](docs/homebrew-test-cases.md) must stay green.
- **Records:** record significant decisions as a new file in `docs/decisions/`.

## Git

- Commit directly to `main` while the project is pre-alpha (owner's instruction). No pull requests unless asked.
- Never commit generated content, build output, secrets or `node_modules`.
