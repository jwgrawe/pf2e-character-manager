# 0007: Desktop app architecture

- **Status:** Accepted, 2026-12-17

## Context

Phase 3 starts the desktop app (`apps/desktop`). ADR 0001 fixed Tauri 2 + React + Vite; ADR 0005 made Pioneer's libraries the engine. Open questions were the UI libraries, where the engine runs, how 60 MB of content loads without the 15 s / 1.1 GB cold load measured in the Pioneer spike (backlog P1), how characters are stored, and how the app keeps access to the user's folder.

## Decision

- **UI:** React 19 + TypeScript (strict, the repository's base config) + Vite, with **Mantine** (MIT) for components and **Zustand** (MIT) for state. Routing is a typed `Route` union in the store; the creation and level-up wizards will be new route variants.
- **Engine in a Web Worker.** The worker hosts `DesktopEngine`: the content registry, an in-memory character repository and Pioneer's application services (`GenerateCharacterService`, `PioneerFileService`, `CharacterService`). It answers with plain data: a `SheetView` in which every number carries its breakdown, with situational (conditional) lines kept apart from the total. The engine stays pure: no I/O, no DOM, no Tauri.
- **Content: build-time bundles, lazy per book.** `scripts/bundle-content.ts` validates every pack with the engine's own schemas and the book-registry source check, then writes one pre-decoded bundle per pack plus an index. At runtime the worker fetches only the enabled books' bundles (Player Core, Player Core 2 and GM Core by default) and the books a loaded character names, and registers them through the engine's trusted path (`contentPackFromKindEntries`). A test checks that a sheet derived from trusted bundles equals one from fully validated packs. Homebrew packs from the library are always fully validated at runtime.
- **Storage behind an adapter.** `StorageAdapter` / `Library` interfaces with a Tauri implementation (dialog + fs plugins) and an in-memory one (browser dev, tests). Library layout: `library.json` (enabled books), `characters/<name>.json`, `homebrew/<pack>.json`.
- **Character file format:** Pioneer's character file (`format: "pioneer-character"`), which names every content entry by pack and slug rather than by id. It is portable between libraries and machines, versioned, and upgraded on read by the character domain.
- **Folder access:** no static filesystem scope. The folder picked in the dialog is granted at runtime; `tauri-plugin-persisted-scope` restores the grant after a restart. Capabilities: `core:default`, `dialog:allow-open` and five fs commands (exists, mkdir, read-dir, read-text-file, write-text-file). Nothing can delete or rename files yet. *Amended in Phase 3:* `rename` (atomic saves, renaming characters) and `remove` (deleting characters, pruning `characters/.history/`) were added, still limited to the runtime-granted folder, with `requireLiteralLeadingDot: false` so the history folder is in scope (see [desktop.md](../desktop.md#security-model)).

## Consequences

- Cold start no longer validates content: loading the three default books plus core rules takes about 0.3 s in the browser instead of about 3 s, and the first sheet derives in about 50–70 ms in the worker.
- The installer embeds all 61 bundles (about 62 MB of JSON, compressed in the binary). Disabled books cost disk space but no load time. Shipping fewer books, or downloading them, can be decided later.
- Bundles are build output and never committed; `bun run build` in `apps/desktop` regenerates changed ones.
- Characters created now come from the engine's random generator (a full, valid level-1 build). The step-by-step builder replaces this flow later without changing storage or the sheet.
- Character ids are per session; the file name identifies a character in the library.
