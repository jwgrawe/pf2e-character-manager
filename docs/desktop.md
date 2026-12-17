# Desktop app (`apps/desktop`)

The Tauri 2 + React app: library folder, character list grouped by campaign profile, campaign profiles with optional rules, creation wizard, level-up with a levels 1–20 timeline, character sheet with breakdowns, Play mode for live tracking, notes and manual adjustments, inventory, homebrew, settings (with a dark / light theme) and an About/licences screen. Architecture and the reasons for it are in [ADR 0007](decisions/0007-desktop-app-architecture.md).

## What it does today

- **First run:** asks for a library folder. The choice and the folder's access grant survive restarts.
- **Characters:** lists the library's character files, grouped by campaign profile (with the profile's optional rules and an **Edit profile** link), or one profile only (the selector beside the title). Each card shows its profile. Each card's menu has **Level up / edit build**, **Rename…** (the file is renamed to match, with its history), **Duplicate**, **Move to profile…** (the impact check first, then it moves and is saved), **History…** and **Delete…** (with a confirmation; a last copy stays in the history). **History…** lists the kept versions (date, level, whether the character was hurt, and any problem reading it); **Restore** writes the chosen version back, and the text it replaces becomes the newest version, so a restore can itself be undone. **New character** opens the creation wizard; **Random character…** makes a complete level-1 character with the engine's character generator (name, role and seed are optional). New, random and imported characters go to the profile shown, or to the default one (a file naming another library's profile is put there, with a warning). **Import character file…** reads a Pioneer character file and saves a copy into the library; when the file carries homebrew the library lacks, the import offers **Save to homebrew/<pack>.json**.
- **Creation wizard** (`src/ui/builder/CreatePage.tsx`): ancestry → heritage → background → class → attributes → skills → feats → spells (casters) → equipment → details. Every step lists the slots the engine's builder services report for 1st level, with what each offers (`slotCandidates`, `featSlots`), from the books and homebrew its campaign profile allows, with the profile's optional rules. The first step shows the profile (and can switch it).
  - Options that are not allowed stay visible, dimmed, with the reason: unmet or unknown prerequisites, a dedication lock, a feat already taken, or a boost already taken in the same set. The engine's `slotRefusal` is the final check, and its refusals are shown, never swallowed.
  - The highlighted option's full text, prerequisites and source are shown beside the list. Keyboard: type to filter, ↑/↓ to move, Enter to choose. Choosing moves on to the next open slot.
  - **Attributes:** ancestry, background and class boosts, then the four free boosts. Partial boosts at +4 and above are worked out by the engine. **Voluntary flaws** are optional chips (any attribute the ancestry doesn't already flaw). **Alternate ancestry boosts** (a checkbox): two free boosts instead of the ancestry's boosts and flaw. Ticking it clears the ancestry boost picks, and unticking it brings the ancestry's own boosts back.
  - **Equipment:** a 15 gp starting purse. Items and kits from the enabled books and homebrew can be bought (paid with change made; refused when the purse is short) or added free. **Return** removes an item and refunds its price.
  - **Details:** the name, and a summary of what is still open or needs re-selection. Picks that need re-selection, or a missing ancestry, background or class, block **Finish and save**; open choices can be made later.
  - A strip of key numbers (attributes, HP, AC, saves, Perception) follows every choice, and **Full sheet** opens the whole live sheet in a drawer. Nothing is written until **Finish and save**; **Cancel** discards the draft. A new character is at full Hit Points.
- **Level-up and build editing** (`src/ui/builder/BuildPage.tsx`): the **timeline** (`LevelTimeline.tsx`) lists levels 1–20. Each level has a chip per kind of choice (boosts, the feats by type, skill increases, class choices, spells, languages), each filled ✓, open ○, invalid ! or planned, and the class features gained there. The character's level is marked **current**. Clicking a level lists its slots for editing: feats, skill increases, boosts (at 5/10/15/20, or every level with Gradual Ability Boosts), class feature choices, prepared spells and the optional rules' slots (Free Archetype, Ancestry Paragon, Dual Class, ABP skill potency).
  - **Level up to N+1** (and **Level down**). Levels above the character's are a plan: picks there don't count until the level is reached.
  - Earlier picks can be changed. Later picks that no longer hold are flagged **Needs re-selection** with the engine's reason, and listed at the top with links to their level.
  - The character's profile and its optional rules are shown above the timeline, with a link to the profile. A chosen pick has a ✎ note button.
  - Build edits stay **unsaved** until **Save**. **Discard changes** reads the saved file back, and leaving the page with unsaved edits asks which to do.
- **Sheet, Play and Notes:** the sheet page has three views, **Sheet**, **Play** and **Notes**, switched at the top left; the choice is remembered. Building and levelling stay on the build page (**Level up / edit build**). Both views start with the same header, in order of weight: Hit Points, then AC, then the saves with Perception, then Class DC, spell DCs and attack, and Speed, and the attribute modifiers small at the end.
- **Sheet view:** attributes, Hit Points (current / maximum), AC, saves, Perception, skills (with proficiency rank), class DC, spell attack and spell DC for each spellcasting entry, speed and Strikes (attack, multiple attack penalty, damage). Hover, focus or click any number to see its breakdown: base terms, modifier lines (struck through when they don't count, with the reason), overrides, and a separate **Situational** section of conditional lines that are not in the total. Numbers with situational lines are marked ◆. Problems the engine reports (a statistic that failed, content that isn't loaded) are shown on the sheet. Sheet edits are saved at once.
  - **Inventory:**
    - add items or kits (buy or add free);
    - remove items;
    - set how each item is carried (worn, held in one or two hands, stowed, dropped);
    - invest items, up to the limit of 10 (the checkbox is disabled at the limit, and the engine refuses more);
    - Bulk carried against the Strength-based encumbered and maximum limits, with an encumbered / over-maximum badge;
    - coins (click to edit).
  - **Modes & options:** toggles and suboptions from the build and from worn or invested items (an item's daily mode, a stance). They are play state; the sheet's numbers follow them.
  - **Spells:** what each prepared slot holds, and innate spells. **Prepare…** opens the build page, where prepared slots are chosen.
  - Laid out in three columns at desktop width (skills | Strikes, spellcasting, modes | spells), with the inventory below.
- **Play view** (`src/ui/sheet/PlayMode.tsx`): what a session needs, above the fold at 1280×800 (`docs/screenshots/13-play-mode.png`).
  - **Session bar:** **Rest** (Hit Points: the Constitution modifier, at least 1, times the level; fatigued and drained eased; doomed down 1), **Daily preparations…** (a dialog that lists each item's daily mode and each prepared slot, then refills slots, focus points and daily uses), **Start session** (hero points to 1, per-session uses back), **Undo** / **Redo**, and the save status.
  - **Hit Points:** an amount and a damage type, then **Damage**, **Heal** or **Temp HP**. Damage goes through the character's immunities, weaknesses and resistances (shown as badges), and the last hit's breakdown is shown ("3 fire, weakness fire +1 → 4"). Temporary Hit Points absorb damage first. **Dying**, **wounded** and **doomed** have steppers; damage to 0 Hit Points makes the character dying by the rules, and the recovery-check buttons (critical success to critical failure) move the dying value. Hero and focus points are pips with **Spend** and **Refocus**.
  - **Conditions:** add any condition, with a value where it has one. Each condition lists what it does to the sheet, grouped ("−2 status: Armor Class, saves, Perception, …"), and every number on the page follows.
  - **Strikes**, **Modes & options**, and **Uses & resources:** innate spells' daily casts, items' and abilities' per-day uses, and **Tracked resources…** for anything else (a name and a maximum, such as a homebrew pool), each with pips.
  - **Tabs** for the long lists: **Spells** (slots per rank, curriculum or font pools apart; click a filled pip to cast and an empty one to refund; cantrips and focus spells), **Skills**, **Items** and **Log** (every play action, newest first). The tab is remembered.
  - **Undo / redo:** each play action keeps the character before it (50 steps, this session only). A build edit clears the steps.
  - **Saving:** play edits are written 0.6 s after the last one (debounced), and before the window closes. A play version is kept in the history at most every 15 minutes, so a long session doesn't push the build versions out.
- **Campaign profiles** (`src/ui/profiles/ProfilesPage.tsx`, [ADR 0012](decisions/0012-campaign-profiles.md)): a profile is the books, homebrew and optional rules a group of characters is built with; every character belongs to one, and one profile is the default for new characters.
  - **Books** by name, with a short description, what each adds (ancestries, classes, feats, spells, items…) and its licence. Remaster books and legacy (pre-Remaster, OGL) books are listed apart; legacy books can be ticked only with **Allow legacy content** on (off by default).
  - **Homebrew:** every pack in `homebrew/`, with its compile problems (file › entry › path); a pack that failed can't be allowed.
  - **Optional rules:** Free Archetype, Automatic Bonus Progression, Proficiency without Level, Gradual Ability Boosts, Dual Class and Ancestry Paragon, all off by default. All six are supported; a rule found incomplete would be shown disabled as "Not supported yet".
  - **House rules:** free text.
  - **New profile**, **Duplicate…**, **Delete…** (a profile with characters moves them to another one first), **Make default for new characters**, and **Locked**: a locked profile can't be changed until it is unlocked.
  - **The impact check:** saving a change to the books, homebrew, legacy setting or rules of a profile with characters first works out every one of them under the proposed profile in the engine worker. Per character it lists the numbers that change (before → after), picks that would need re-selection, choices gained and lost, and new problems; **Save the profile** or **Cancel**. Picks from content a profile no longer allows are kept and flagged, never deleted.
- **Notes view** (`src/ui/notes/NotesView.tsx`): saved in the character file at once.
  - **Note sections:** Backstory, Appearance, Personality, Allies and contacts, Session notes to start with; add, rename and delete sections.
  - **Manual adjustments:** a label, what it changes (any of the character's statistics, or a group: all saves, skill checks, attack rolls, Strike damage, speeds), a value, a bonus type (circumstance, status, item, untyped) and a note. They are real modifiers: the stacking rules apply, they show in breakdowns as "Manual: <label>", and they can be switched off and on or removed. An adjustment whose target the character doesn't have is shown with the problem.
  - **Custom entries:** abilities, actions, items, features or notes that aren't in any book: a name, text, traits and an action cost. Text only.
  - **Notes on picks and items:** the ✎ button beside a chosen pick on the build page or an item in the inventory; all of them are listed here.
- **Homebrew** (`src/ui/HomebrewPage.tsx`): every pack in the library's `homebrew/` folder, whether it is loaded or not, with its entry counts and problems as **file › entry › path: message**. **Reload homebrew** reads the folder again and recomputes open sheets and builds. **Import sample (Our Campaign Homebrew)** copies the shipped sample sources (the HB-1 to HB-5 test cases, `content/homebrew-examples/our-campaign/`) into `homebrew/our-campaign/`. Packs are allowed **per campaign profile**, on the Profiles page; the character file records its profile's homebrew in `character.packs`.
- **Settings:** the library location, a link to the campaign profiles (books, homebrew and optional rules are chosen there), and diagnostics (time to first sheet and content-load timings).
- **About & licences:** renders `content/NOTICE.md`, `CONTENT-LICENSES.md`, `THIRD_PARTY_NOTICES.md` and `LICENSE`. The Paizo Community Use notice is shown in full there and on the first-run screen, and summarised in the footer of every screen.

- **Settings:** also **Appearance**: Dark (the default), Light or Follow system. This is an app setting kept by the webview, not in a character or the library.

**Not yet:**
- **Which prepared spell was cast.** Prepared slots are counted per rank (and per pool, such as a wizard's curriculum slot); the play state doesn't record which of the prepared spells was expended.
- **Innate spells** that aren't cantrips are counted as once a day, because the content gives no frequency for them.
- **Undo** lasts for the session only.
- A play save also writes any unsaved build edits; Play mode warns when there are some.
- The homebrew editor ([ux-direction.md](ux-direction.md)).
- Dual Class with two spellcasting classes, and optional rules combined (ABP with PWoL), are not covered by tests yet.

### How state is kept

Characters live in the engine worker (an in-memory repository). The store (`src/state/app-store.ts`) sends each edit to the engine first, which refuses what the rules don't allow, and only then writes the file:

- **sheet edits** (inventory, coins, modes) are written at once;
- **play edits** (Hit Points, conditions, slots, points, uses) are written 0.6 s after the last one, and flushed when the window closes or the page hides;
- **build edits** mark the character unsaved until Save or Discard;
- the **wizard's draft** is written only when it finishes.

Edits run one at a time in a queue, so each reads the version the previous one wrote. The engine refuses impossible play actions (casting from an empty slot, spending a point there isn't), and the refusal is shown.

## Library folder

```
<library>/
  library.json                 { "version": 2, "defaultProfile": "default", "profiles": [{ "id": "default", "name": "Default",
                                 "books": [...], "legacyContent": false, "homebrew": [...], "rules": {...}, "locked": false, "notes": "" }] }
  characters/<name>.json       one Pioneer character file per character, plus our "manager" member
  characters/.history/<name>/  the last 10 versions of each character file (timestamped .json)
  homebrew/<pack>.json         compiled homebrew packs: { "pack": { id, title, publisher, license: "homebrew" }, "entries": [...] }
  homebrew/<pack>/pack.yaml    homebrew sources (docs/homebrew-format.md), with one or more YAML/JSON entry files
```

- **`library.json`** is version 2 (campaign profiles, ADR 0012). A version 1 file (`{ "version": 1, "books": [...] }`) is upgraded on read: its books become the Default profile, which also allows every homebrew pack the characters used, and the file is written back. A newer version is refused, not overwritten.
- **Character files** use Pioneer's character format (`"format": "pioneer-character"`), with one member of ours at the top level: `manager` (`{ schemaVersion: 1, profile, notes: [{ id, title, text }], entryNotes: { "slot:…" | "item:…" | "entry:…" | "custom:…": text }, customEntries: [...] }`). It is split off before Pioneer reads the file. A file without it is upgraded into the default profile (Pioneer's own notes, appearance and personality text become note sections); a newer `schemaVersion` is refused. Manual adjustments are Pioneer custom effects in the character itself. It names each content entry by pack and slug, for example `{ "source": "player-core", "slug": "class:fighter" }`, so a file works in any library with those books. Older character schema versions are upgraded on read.
- **Saving is atomic.** The new text is written to `<name>.json.tmp`, then renamed over the file, so a crash leaves the old file or the new one, never half of one. Before a file is replaced or deleted, its previous text is copied into `characters/.history/<name>/`. Only the last 10 versions are kept, and saving unchanged text writes nothing. Play saves keep a version at most every 15 minutes.
- **Homebrew** in `homebrew/` is loaded when the library opens and on **Reload homebrew**. Compiled packs (`*.json`) are validated, then each source folder is compiled with the homebrew compiler (`@pioneer/interop/homebrew`, ADR 0008). Sources are compiled against the official books they reference and the homebrew loaded before them. A pack that fails, or whose id clashes with another pack, is listed with its problems; the others still load. Sources are parsed with the `yaml` package (ISC), because `Bun.YAML` is not available in the webview.
- **Book loading:** a character that names content from a book its profile doesn't allow still loads that book, so its numbers come out; the picks from it are flagged as needing re-selection.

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
| `bun run e2e:builder` | The builder end to end: it imports the sample homebrew, then creates a level-1 Gnome Wizard in the wizard (Our Campaign Homebrew enabled). It levels the character to 5 with the HB-2 feat (Frostbreath Lineage) and prepares its spell (Breathe Frost). It adds, wears and invests the HB-3 slime and switches its mode, checking that Deception changes (+1 → +8 → +1). Finally it duplicates, renames and deletes a character. It reports how long each pick and each options listing took. Writes screenshots 09–12. |
| `bun run e2e:profiles` | Campaign profiles end to end (`e2e/profiles.mjs [count]`, default 8): imports generated characters at levels 1–20 (`e2e/make-profiles-fixture.ts`), turns on PWoL and Free Archetype in the Default profile through the impact check (and times it), checks AC drops by the level and the timeline shows the free archetype slots, locks and unlocks, takes a book away and cancels, makes a second profile, moves a character into it and deletes it with the reassign. Then notes, a custom entry and a manual adjustment seen in the AC breakdown, switched off and on, and a restart that keeps it all. One light-theme shot. Writes screenshots 16–21 at 1280×800. |
| `bun run e2e:play` | Play mode end to end, on a fixture (`e2e/make-play-fixture.ts`: a level-1 gnome wizard with the sample homebrew and the slime worn): fire damage against a weakness, frightened 2, casting, focus and hero points, Rest, daily preparations with the slime's mode, the log, undo and redo, then a restart (`?persist` keeps the in-browser library) with everything still there, and restoring a version from the history. Writes screenshots 13–14. |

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
  - `core:window:allow-destroy`, so the close handler can write pending play saves and then close the window;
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
| Frontend | The UI bundle is 911 kB (272 kB gzip), the engine worker 939 kB, and the CSS 271 kB. |
| Builder, engine side (bun, Gnome Wizard with homebrew) | A slot's options take 40–330 ms (feat slots are the slowest), an edit 20–55 ms, and a build view 20–130 ms. |
| Builder in Chromium (`e2e/builder.mjs`), before the caches | About 0.3–1.1 s per choice through the UI. |
| Builder in Chromium, now | 56 picks (click → the slot shows it): **median 145 ms, p90 230 ms, max 311 ms**. Options listings: median 37 ms, p90 47 ms, max 152 ms. The whole run takes 24 s (was about 52 s). The slowest picks wait behind the sheet being worked out again. Engine side, a spell slot's options went from 400–635 ms to 28–98 ms: slot content and the build timeline are cached, and the domain reads a slot's skill slot and boost sets once per document. About 30% of what remains is schema parsing inside rule evaluation. |
| **Profile impact check** in Chromium (`e2e/profiles.mjs`, PWoL + Free Archetype on, generated characters at levels 1–20) | **8 characters: 1.2–1.3 s** in the worker (1.35 s click → report shown); **20 characters: 2.8–3.3 s**. In bun (unit test), 4 characters at levels 1/3/5/7: 0.94 s cold, 0.53 s warm. Each character is worked out in full under the proposed profile. |
| Play mode in Chromium (`e2e/play.mjs`), click → repaint | Damage 230–270 ms, a condition 200–290 ms, casting about 160 ms, focus 80–130 ms, hero points 110–150 ms, Rest 195–370 ms, daily preparations 220–275 ms, undo/redo 110–160 ms. |

## Layout of `apps/desktop`

```
scripts/bundle-content.ts   build-time content bundles (validated with the engine's schemas)
src/engine/                 worker side: DesktopEngine, content and homebrew loading, view models (sheet, build slots
                            and options, inventory, rich text), English messages, worker + client
src/storage/                StorageAdapter interface, Tauri and in-memory adapters
src/state/                  Zustand store (routing, library, sheets, metrics), library.json schema
src/ui/                     pages and components (Mantine); builder/ (wizard, level-up, timeline, slot picker), sheet/ (vitals,
                            Play mode, inventory, shop, modes, spells, daily preparations), profiles/ (profiles page, impact
                            report, book descriptions), notes/ (Notes view, entry notes)
src-tauri/                  Rust shell: plugins, capabilities, config, icons
e2e/                        Playwright drivers (drive.mjs, builder.mjs, play.mjs, profiles.mjs), shared harness, fixture makers
```

## Screenshots

These are in `docs/screenshots/`:

- `01-first-run.png` to `06-about.png`: the browser preview, driven by `e2e/drive.mjs`.
- `09-wizard-attributes.png`: the creation wizard's attribute step, with the live strip and voluntary flaws.
- `10-level-up.png`: the build page at level 5, with Breathe Frost (homebrew) prepared in a Wizard slot.
- `11-inventory-modes.png`: the sheet's spells, modes (the slime's daily mode) and inventory (Bulk, invested 1/10).
- `12-homebrew.png`: the Homebrew page after importing the sample.
- Shots 09–12 are driven by `e2e/builder.mjs`.
- `13-play-mode.png`: Play mode after damage, frightened 2 and a cast; `14-daily-preparations.png`: the daily preparations dialog. Both are driven by `e2e/play.mjs`.
- `16-profiles.png`: the profile editor's books, Remaster and legacy apart (`16-profiles-light.png`: the same in the light theme); `17-profile-impact.png`: the impact check for turning on PWoL and Free Archetype; `18-timeline.png`: the build timeline with Free Archetype slots; `19-characters-by-profile.png`: the character list grouped by profile; `20-notes.png`: the Notes view with a section, a manual adjustment and a custom entry; `21-manual-adjustment.png`: "Manual: GM ruling: river blessing" in the AC breakdown. Driven by `e2e/profiles.mjs` at 1280×800.
- Screenshots 01–06, 09–14 and 16–21 are in the dark theme (01–14 retaken with the higher-contrast dark palette).
- `07-tauri-linux-sheet.png` and `08-tauri-linux-diagnostics.png`: the Linux release build under Xvfb, using the real GTK folder dialog and a real library folder.
- `15-tauri-linux-play.png`: the Linux release build in Play mode, right after **Random character…** wrote a new file to a real library.

## Linux release smoke test (2026-12-17)

The release build (`bun run tauri:build:linux`, 2 min 08 s, `.deb` 10.8 MiB) was run under Xvfb with a real library folder, chosen in the GTK folder dialog. It had a character and the sample homebrew sources in `homebrew/our-campaign/`. All of these worked:

- the homebrew sources compiled on load, and the character listed its pack;
- the dark theme in WebKitGTK;
- in Play mode, damage, a cast and the slime's mode, with the window closed 150 ms after the last edit. The file on disk had all three (the close handler's flush), the window closed and the process exited;
- after a restart, the sheet reopened in Play mode with the same Hit Points, spent slot and mode;
- a play version in `characters/.history/`;
- Duplicate, Rename (the history folder moved with the file) and Delete (the last copy kept in the history);
- History → Restore: the file was restored, and the text it replaced was kept as a new version;
- **Random character…** wrote a new character file;
- no `.tmp` files were left behind.
