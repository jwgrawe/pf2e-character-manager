# Desktop app (`apps/desktop`)

The Tauri 2 + React app: library folder, character list, creation wizard, level-up, character sheet with breakdowns, inventory, homebrew, settings and an About/licences screen. Architecture and the reasons for it are in [ADR 0007](decisions/0007-desktop-app-architecture.md).

## What it does today

- **First run:** asks for a library folder. The choice and the folder's access grant survive restarts.
- **Characters:** lists the library's character files. Each card's menu has **Level up / edit build**, **Rename…** (the file is renamed to match, with its history), **Duplicate** and **Delete…** (with a confirmation; a last copy stays in the history). **New character** opens the creation wizard; **Random character…** makes a complete level-1 character with the engine's character generator (name, role and seed are optional). **Import character file…** reads a Pioneer character file and saves a copy into the library; when the file carries homebrew the library lacks, the import offers **Save to homebrew/<pack>.json**.
- **Creation wizard** (`src/ui/builder/CreatePage.tsx`): ancestry → heritage → background → class → attributes → skills → feats → spells (casters) → equipment → details. Every step lists the slots the engine's builder services report for 1st level, with what each offers (`slotCandidates`, `featSlots`), from the enabled books and the homebrew packs ticked on the first step.
  - Options that are not allowed stay visible, dimmed, with the reason: unmet or unknown prerequisites, a dedication lock, a feat already taken, or a boost already taken in the same set. The engine's `slotRefusal` is the final check, and its refusals are shown, never swallowed.
  - The highlighted option's full text, prerequisites and source are shown beside the list. Keyboard: type to filter, ↑/↓ to move, Enter to choose. Choosing moves on to the next open slot.
  - **Attributes:** ancestry, background and class boosts, then the four free boosts. Partial boosts at +4 and above are worked out by the engine. **Voluntary flaws** are optional chips (any attribute the ancestry doesn't already flaw). Alternate ancestry boosts are not supported yet (see *Not yet*).
  - **Equipment:** a 15 gp starting purse. Items and kits from the enabled books and homebrew can be bought (paid with change made; refused when the purse is short) or added free. **Return** removes an item and refunds its price.
  - **Details:** the name, and a summary of what is still open or needs re-selection. Picks that need re-selection, or a missing ancestry, background or class, block **Finish and save**; open choices can be made later.
  - A strip of key numbers (attributes, HP, AC, saves, Perception) follows every choice, and **Full sheet** opens the whole live sheet in a drawer. Nothing is written until **Finish and save**; **Cancel** discards the draft. A new character is at full Hit Points.
- **Level-up and build editing** (`src/ui/builder/BuildPage.tsx`): levels 1–20, each with its count of open choices and picks that need re-selection. Each level's slots are listed: feats, skill increases, boosts at 5/10/15/20, class feature choices and prepared spells.
  - **Level up to N+1** (and **Level down**). Levels above the character's are a plan: picks there don't count until the level is reached.
  - Earlier picks can be changed. Later picks that no longer hold are flagged **Needs re-selection** with the engine's reason, and listed at the top with links to their level.
  - The character's homebrew packs can be changed here too.
  - Build edits stay **unsaved** until **Save**. **Discard changes** reads the saved file back, and leaving the page with unsaved edits asks which to do.
- **Sheet:** attributes, Hit Points (current / maximum), AC, saves, Perception, skills (with proficiency rank), class DC, spell attack and spell DC for each spellcasting entry, speed and Strikes (attack, multiple attack penalty, damage). Hover, focus or click any number to see its breakdown: base terms, modifier lines (struck through when they don't count, with the reason), overrides, and a separate **Situational** section of conditional lines that are not in the total. Numbers with situational lines are marked ◆. Problems the engine reports (a statistic that failed, content that isn't loaded) are shown on the sheet. Sheet edits are saved at once.
  - **Inventory:**
    - add items or kits (buy or add free);
    - remove items;
    - set how each item is carried (worn, held in one or two hands, stowed, dropped);
    - invest items, up to the limit of 10 (the checkbox is disabled at the limit, and the engine refuses more);
    - Bulk carried against the Strength-based encumbered and maximum limits, with an encumbered / over-maximum badge;
    - coins (click to edit).
  - **Modes & options:** toggles and suboptions from the build and from worn or invested items (an item's daily mode, a stance). They are play state; the sheet's numbers follow them.
  - **Spells:** what each prepared slot holds, and innate spells. **Prepare…** opens the build page, where prepared slots are chosen.
- **Homebrew** (`src/ui/HomebrewPage.tsx`): every pack in the library's `homebrew/` folder, whether it is loaded or not, with its entry counts and problems as **file › entry › path: message**. **Reload homebrew** reads the folder again and recomputes open sheets and builds. **Import sample (Our Campaign Homebrew)** copies the shipped sample sources (the HB-1 to HB-5 test cases, `content/homebrew-examples/our-campaign/`) into `homebrew/our-campaign/`. Packs are enabled **per character**, in the wizard's first step or on the build page; the character file records them (`character.packs`).
- **Settings:** the library location, which books are enabled (saved in the library's `library.json`), and diagnostics (time to first sheet and content-load timings).
- **About & licences:** renders `content/NOTICE.md`, `CONTENT-LICENSES.md`, `THIRD_PARTY_NOTICES.md` and `LICENSE`. The Paizo Community Use notice is shown in full there and on the first-run screen, and summarised in the footer of every screen.

**Not yet:**
- **Alternate ancestry boosts** (two free boosts instead of the ancestry's boosts and flaw). The engine's `attribute-boosts.ts` has no slot for the choice yet. It needs an additive domain change: a marker slot that `readBoostSets` reads as `[FREE, FREE]` with no ancestry flaws, plus its refusal and status.
- **Live tracking** of HP, conditions and slots (the next phase). Play state already lives in the character file and the engine's play service, and the store keeps no copy of it.
- A history browser to restore earlier versions; the versions are on disk (below).
- The homebrew editor.

### How state is kept

Characters live in the engine worker (an in-memory repository). The store (`src/state/app-store.ts`) sends each edit to the engine first, which refuses what the rules don't allow, and only then writes the file:

- **sheet edits** (inventory, coins, modes) are written at once;
- **build edits** mark the character unsaved until Save or Discard;
- the **wizard's draft** is written only when it finishes.

Edits run one at a time in a queue, so each reads the version the previous one wrote.

## Library folder

```
<library>/
  library.json                 { "version": 1, "books": ["player-core", "player-core-2", "gm-core"] }
  characters/<name>.json       one Pioneer character file per character
  characters/.history/<name>/  the last 10 versions of each character file (timestamped .json)
  homebrew/<pack>.json         compiled homebrew packs: { "pack": { id, title, publisher, license: "homebrew" }, "entries": [...] }
  homebrew/<pack>/pack.yaml    homebrew sources (docs/homebrew-format.md), with one or more YAML/JSON entry files
```

- **Character files** use Pioneer's character format (`"format": "pioneer-character"`). It names each content entry by pack and slug, for example `{ "source": "player-core", "slug": "class:fighter" }`, so a file works in any library with those books. Older character schema versions are upgraded on read.
- **Saving is atomic.** The new text is written to `<name>.json.tmp`, then renamed over the file, so a crash leaves the old file or the new one, never half of one. Before a file is replaced or deleted, its previous text is copied into `characters/.history/<name>/`. Only the last 10 versions are kept, and saving unchanged text writes nothing.
- **Homebrew** in `homebrew/` is loaded when the library opens and on **Reload homebrew**. Compiled packs (`*.json`) are validated, then each source folder is compiled with the homebrew compiler (`@pioneer/interop/homebrew`, ADR 0008). Sources are compiled against the official books they reference and the homebrew loaded before them. A pack that fails, or whose id clashes with another pack, is listed with its problems; the others still load. Sources are parsed with the `yaml` package (ISC), because `Bun.YAML` is not available in the webview.
- **Book loading:** a character that names content from a book that isn't enabled still loads that book.

## Running it

### Prerequisites on Windows

1. **Bun ≥ 1.4:** in PowerShell, `powershell -c "irm bun.sh/install.ps1 | iex"`.
2. **Rust** via [rustup](https://rustup.rs/), using the default stable MSVC toolchain (`rustup default stable-msvc`).
3. **Microsoft C++ Build Tools:** install [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with the **Desktop development with C++** workload. That gives you MSVC and a Windows 10/11 SDK.
4. **WebView2:** preinstalled on Windows 11 and current Windows 10. Otherwise install the Evergreen runtime from Microsoft. The installer downloads it if it is missing.
5. Disk space: budget about 8–10 GB for Rust's `target/` folder and caches.

macOS and Linux need the same Bun and Rust setup, plus the [Tauri system dependencies](https://v2.tauri.app/start/prerequisites/). On Ubuntu that is `libwebkit2gtk-4.1-dev build-essential libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev`.

### Commands

From the repository root:

```sh
bun install --ignore-scripts
cd apps/desktop
bun run tauri:dev        # desktop app with hot reload (first Rust build takes a few minutes)
bun run tauri:build      # release build; on Windows: NSIS .exe + MSI under src-tauri/target/release/bundle/
```

| Script (in `apps/desktop`) | What it does |
|---|---|
| `bun run dev` | The UI alone in a browser at http://localhost:1420. It uses the in-memory library adapter, so nothing is saved. Handy for UI work. |
| `bun run content` | Rebuilds the content bundles in `public/content/`. Only changed packs are rebuilt; use `--force` for all, or `--only=player-core,gm-core` for some. `dev` needs these; `build` makes them itself. |
| `bun run build` | Content bundles, then the Vite production build into `dist/`. |
| `bun run tauri:build:linux` | A Linux `.deb`. |
| `bun run tauri:build:windows-cross` | A Windows NSIS installer cross-built from Linux (see below). |
| `bun run test` | The app's unit tests (also part of `bun run check` at the root). |
| `bun run e2e` | Drives the production build in Chromium with Playwright and writes screenshots to `docs/screenshots/`. Run `bun run build` first; it needs Playwright with Chromium installed. |
| `node e2e/builder.mjs` | The builder end to end: it imports the sample homebrew, then creates a level-1 Gnome Wizard in the wizard (Our Campaign Homebrew enabled). It levels the character to 5 with the HB-2 feat (Frostbreath Lineage) and prepares its spell (Breathe Frost). It adds, wears and invests the HB-3 slime and switches its mode, checking that Deception changes (+1 → +8 → +1). Finally it duplicates, renames and deletes a character. Writes screenshots 09–12. |

### Windows installers from CI

`.github/workflows/desktop.yml` has two jobs:

- On every push and pull request, it runs `bun run check` on Ubuntu, and builds NSIS and MSI installers on `windows-latest` with `tauri-apps/tauri-action`. The installers are uploaded as workflow artifacts.
- On a `v*` tag, it attaches the installers to a draft, pre-release GitHub Release.

Builds are unsigned. On first launch, Windows SmartScreen asks for confirmation: choose **More info → Run anyway** (see ADR 0001 for signing options).

### Cross-building the Windows installer on Linux

This is experimental in Tauri and builds NSIS only (no MSI, no signing). It is useful as a quick check; CI remains the release path.

- **Prerequisites:**
  - `rustup target add x86_64-pc-windows-msvc`
  - `cargo install --locked cargo-xwin`
  - `apt install nsis lld llvm clang`
  - `ln -s /usr/bin/clang-cl-18 /usr/local/bin/clang-cl`
- **Build:** `bun run tauri:build:windows-cross`. The installer is written to `src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/`.
- **Licence note:** cargo-xwin downloads Microsoft's CRT and SDK on the first build. These are covered by Microsoft's licence terms.

## Security model

- **Capabilities.** `src-tauri/capabilities/default.json` grants only:
  - `core:default`;
  - `dialog:allow-open`;
  - the fs commands `exists`, `mkdir`, `read-dir`, `read-text-file`, `write-text-file`, `rename` and `remove`.

  `rename` is used for atomic saves and for renaming characters (and their history folder); `remove` is used for deleting a character (after its last version is copied to the history) and for pruning the history. Both are limited to the runtime-granted library folder, like every other fs command. The app never deletes anything outside `characters/`.
- **Dot folders.** `plugins.fs.requireLiteralLeadingDot` is `false` in `tauri.conf.json`, so the runtime scope's glob also covers `characters/.history/`. Without it, Tauri's default on Unix refuses paths with a dot-folder component.
- **No static filesystem scope.** The folder picked in the dialog is granted at runtime. `tauri-plugin-persisted-scope` restores that grant at the next start. Any path outside it is refused by Tauri.
- **If access is lost** (the folder was moved, or its grant was lost), the first-run screen explains what happened and asks for the folder again.
- **Strict CSP.** `'self'` only, plus Tauri IPC. There is no remote content. Links in the licence texts are not followed inside the window.

## Measurements (2026-12-17, 4 vCPU Linux sandbox)

| What | Result |
|---|---|
| Content bundles: 61 packs, 62 MB of JSON | Built and validated in 11 s. Incremental rebuilds with nothing changed take 0 s. |
| Opening a library, loading core rules + Player Core 1/2 + GM Core (trusted bundles) | About 0.3 s in Chromium (`vite preview`). The validated path measured 2.8–3.2 s (backlog P1). |
| **Time to first sheet**, Tauri release build, Linux WebKitGTK under Xvfb (software rendering), restart with the library and last sheet restored | **0.81 s** after page start: library ready at 0.46 s, sheet derived in the worker in 0.23 s. Process start and webview creation come before that. |
| Time to first sheet in Chromium | About 1.7 s after page load. This includes clicking through the in-memory library and generating a character. The sheet request to paint takes about 0.1 s, and deriving it takes 55–70 ms. |
| Creating a character (generator) | About 0.85 s per character in Chromium. |
| Release build, Linux (`tauri build --bundles deb`) | 2 min 50 s with warm dependencies. The binary is 14.6 MB and the `.deb` 10.7 MiB. |
| Windows cross-build (`cargo-xwin`, NSIS) | 2 min 41 s with warm dependencies. `pf2e-character-manager.exe` is 14.1 MB; the **NSIS installer is 10.3 MiB**. All content bundles are embedded, compressed. |
| Frontend | The UI bundle is 792 kB (237 kB gzip), the engine worker 906 kB, and the CSS 270 kB. |
| Builder, engine side (bun, Gnome Wizard with homebrew) | A slot's options take 40–330 ms (feat slots are the slowest), an edit 20–55 ms, and a build view 20–130 ms. |
| Builder in Chromium (`e2e/builder.mjs`) | About 0.3–1.1 s per choice through the UI. This covers the options, the edit, and the build and sheet worked out again. The creation wizard took about 22 s and levelling to 5 about 25 s, both at driver speed. Skill and spell slots, with their long option lists, are the slowest. |

## Layout of `apps/desktop`

```
scripts/bundle-content.ts   build-time content bundles (validated with the engine's schemas)
src/engine/                 worker side: DesktopEngine, content and homebrew loading, view models (sheet, build slots
                            and options, inventory, rich text), English messages, worker + client
src/storage/                StorageAdapter interface, Tauri and in-memory adapters
src/state/                  Zustand store (routing, library, sheets, metrics), library.json schema
src/ui/                     pages and components (Mantine); builder/ (wizard, level-up, slot picker), sheet/ (inventory,
                            shop, modes, spells)
src-tauri/                  Rust shell: plugins, capabilities, config, icons
e2e/                        Playwright drivers (drive.mjs, builder.mjs), shared harness, fixture maker
```

## Screenshots

These are in `docs/screenshots/`:

- `01-first-run.png` to `06-about.png`: the browser preview, driven by `e2e/drive.mjs`.
- `09-wizard-attributes.png`: the creation wizard's attribute step, with the live strip and voluntary flaws.
- `10-level-up.png`: the build page at level 5, with Breathe Frost (homebrew) prepared in a Wizard slot.
- `11-inventory-modes.png`: the sheet's spells, modes (the slime's daily mode) and inventory (Bulk, invested 1/10).
- `12-homebrew.png`: the Homebrew page after importing the sample.
- Shots 09–12 are driven by `e2e/builder.mjs`.
- `07-tauri-linux-sheet.png` and `08-tauri-linux-diagnostics.png`: the Linux release build under Xvfb, using the real GTK folder dialog and a real library folder.
