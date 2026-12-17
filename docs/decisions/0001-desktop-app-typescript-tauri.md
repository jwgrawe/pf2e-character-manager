# 0001: Desktop app in TypeScript with a Tauri 2 shell

- **Status:** Accepted, 2026-12-17

## Context

- **Platform:** the owner wants a computer-first tool; Windows is primary, and macOS/Linux are welcome if cheap.
- **Storage:** characters and homebrew should live as plain files on disk.
- **Who writes it:** an AI coding agent writes all the code, so strong typing and fast tests matter.
- **Reference code:** the game data is JSON. Every relevant reference implementation is TypeScript: Foundry pf2e, Wanderer's Guide, Pioneer and Open Character Format.

## Decision

- **Language:** TypeScript (strict) everywhere except the thin desktop shell.
- **UI:** React with Vite.
- **Desktop shell:** Tauri 2. On Windows it uses the system WebView2 for the UI, and it stores files through the scoped filesystem plugin.
- **Fallback:** Electron, if Tauri shows blocking problems. Storage sits behind an adapter interface so the shell can be swapped.
- **Rejected alternatives:**
  - a Rust core, because the rules maths is trivial and the reference code is TypeScript;
  - C#/Avalonia, Kotlin Multiplatform and Python, because of a weaker UI ecosystem and weaker fit with the data;
  - a browser-only app, because there is no reliable access to real files outside Chromium.

## Consequences

- Installers are small, about 5–15 MB, compared with 100+ MB for Electron.
- The same UI could be published as a website later. Only storage would need a browser adapter.
- Windows installers are built either on GitHub Actions `windows-latest` runners or by cross-compiling (see the Tauri spike notes).
- Linux uses WebKitGTK, which has known NVIDIA quirks; macOS uses WebKit. These are secondary targets.
