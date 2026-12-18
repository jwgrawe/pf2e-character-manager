# Desktop app (`apps/desktop`)

The Tauri 2 + React app: library folder, character list grouped by campaign profile, campaign profiles with optional rules, a one-page creation flow, Build mode's level timeline with one shared picker, character sheet with breakdowns, Play mode for live tracking, notes and manual adjustments, inventory, homebrew, settings (with a dark / light theme) and an About/licences screen. Architecture and the reasons for it are in [ADR 0007](decisions/0007-desktop-app-architecture.md).

## What it does today

- **First run:** asks for a library folder. The choice and the folder's access grant survive restarts.
- **App shell** ([ADR 0017](decisions/0017-app-shell-autosave.md)): the top bar has **Characters**, **Campaign profiles**, **Settings** and **About & licences**. There is no Save button anywhere: every change is written as it is made (see "How state is kept").
- **Character header** (`src/ui/character/CharacterHeader.tsx`): every open character (Build, Play, and the creation page) starts with the same header. It has **← Characters**, the name with "Level N · Ancestry Class", and in the middle a large **Build | Play** switch: the character's two modes, each in its own colour (Build grape, Play teal), which the header's top edge takes too. In Play mode, a tab row **Play | Sheet | Notes** sits on the header's bottom edge. In Play, the **Build** half shows a count of the required choices still open. On the right are **Undo** / **Redo** (the session's changes, build edits included; the button's tooltip names the change), the save status ("✓ Saved", "Saving…" or "Not saved: <reason>"), a **Notes** button (notebook icon) that opens Play's Notes tab from either mode, and a ⋯ menu with **Open this character when the app starts**, **Rename…**, **Move to another campaign profile…** and **History…**. The second row names the character's **campaign profile** (a link to it in the profile editor), its optional rules as badges and, when set, "Opens at start-up", with a line on the right saying what the mode or tab is for.
- **Characters:** lists the library's character files, grouped by campaign profile (with the profile's optional rules and an **Edit campaign profile** link), or one profile only (the selector beside the title). Each card has **Build** and **Play** buttons and a column of facts: campaign profile, homebrew, file, and whether it opens at start-up. Each card's menu has **Open this character when the app starts**, **Rename…** (the file is renamed to match, with its history), **Duplicate**, **Move to campaign profile…** (the impact check first, then it moves and is saved), **History…** and **Delete…** (with a confirmation; a last copy stays in the history). **History…** lists the kept versions (date, level, whether the character was hurt, and any problem reading it); **Restore** writes the chosen version back, and the text it replaces becomes the newest version, so a restore can itself be undone. **New character** opens the creation page (**Continue new character** while one is under way); **Random character…**, in the page's ⋯ menu (it is mostly for testing), makes a complete level-1 character with the engine's character generator (name, role and seed are optional). New, random and imported characters go to the profile shown, or to the default one (a file naming another library's profile is put there, with a warning). **Import character file…** reads a Pioneer character file and saves a copy into the library; when the file carries homebrew the library lacks, the import offers **Save to homebrew/<pack>.json**.
- **Build mode** (`src/ui/builder/`, [ADR 0018](decisions/0018-build-mode-timeline-and-picker.md)): top to bottom,
  - **the open-choices line** (`OpenChoicesBanner.tsx`): one quiet line (a small orange dot, red when a pick needs re-selection, then the count) listing the required choices still open at or below the character's level (feats, boosts, skills, languages, class choices, the spells a spontaneous caster must know; never prepared spells, gear or details) and the picks needing re-selection, each a link that scrolls to its cell, and **Next ▸**, which opens the picker on the first. The count is the engine's `BuildView.required`. In Play, the header's **Build** button shows the same count as a badge.
  - **the summary strip** (`BuildSummaryStrip.tsx`, sticky): the attributes, largest, with the key attribute marked ▲ and partial boosts ½, and a brief highlight on the one a pick changed; then the defences (HP, AC, Fortitude, Reflex, Will, Perception); then Class DC and Speed. Every number has its breakdown. **Sheet** opens the whole live sheet in a drawer, as a peek.
  - **the level timeline** (`BuildTimeline.tsx`, `LevelSection.tsx`, `ChoiceCell.tsx`): one section per level, newest at the top. Above the character's level sits a dashed **Level N+1 – not reached** section with **Reach level N+1**; unfolded, its choices can be planned. **Plan further ahead** shows levels N+2–20 for planning too. The current level's ⋯ menu has **Lower to level N−1** (picks above it are kept, as a plan). The current level is open; an older level folds to one line (its features and picks) unless it has open required choices or picks needing re-selection; any level can be opened. A slim rail of levels 20–1 on the left jumps to a level and shows its state (done, open, needs re-selection, planned).
  - **a level** has a fixed category column and a grid of choice cells beside it: **Origins** (1st level: the origin cards), **Class features** (each feature's name opens its rules text, with the choices it asks for under it), **Attribute boosts** (the boost table; at 5th, 10th, 15th and 20th level only that level's column), **feats by type** (one row per kind: Fighter feats, Skill feats, General feats, Free archetype feats…), **Skills** (trained skills, increases, languages), **Spells & slots** (the spell slots the level adds, "Wizard: 2 rank 3", with the cells one click away) and **Other choices**. A pick's own choices sit indented under it (Assurance's skill under Assurance). A cell shows its state: ○ open (orange edge when required), ✓ chosen, ◌ planned, ⚠ needs re-selection (red, the reason in its tooltip), ⚑ picked anyway (with the note in its tooltip and an ANYWAY tag).
  - **picks kept for slots the character no longer has** are listed under the levels, and can be cleared.
  - The profile's optional rules, homebrew and each arcane prepared entry's **<Entry> spellbook…** sit above the timeline.
  - Every build edit is saved 0.6 s after the last one; **Undo** in the header takes it back.
- **The picker** (`Picker.tsx`): every choice opens the same dialog, nearly full-screen over the page.
  - The title names the choice and its level ("Choose: Level 4 · Barbarian feat", "· a plan" above the character's level). **Scope tabs** appear when the options fall into kinds: the slot's own feats, Dedications, Archetype feats and All (a free archetype slot opens on Dedications).
  - **Filters** are always visible on the left: level (or rank) range, rarity, traits (all of), source and action cost. Each active filter shows as a removable token over the list, and **Reset filters** clears them. The filters are remembered per kind of choice for the session. The search box matches names, traits and the rules text.
  - **The list** has fixed columns (name, current pick ✓, rarity, actions, level, source). It is grouped: **Eligible** first, then **Check yourself** (free-text prerequisites the engine can't check: picked with "I meet the prerequisites"), then a collapsed **Not eligible** group, each row with its reason (unmet prerequisites, already taken, refused by the profile, a boost already in the set).
  - **The detail pane** is never empty: the rules text, the facts, each prerequisite met ✓, not met ✗ or to check ?, the choices the pick will ask for next, and why an option is not eligible.
  - **Choose** (or double-click, or Enter), **Clear pick**, a ✎ note, **Cancel**. After a pick the picker moves on to the next open choice like it at that level, or closes.
  - **Pick anyway…** on a not-eligible option (the owner's decision: always allowed, in every profile): a panel says why the rules refuse it and takes a note ("GM allowed it…"). The pick is stored as an override in the character file (schema 34, `build.pickOverrides`), flagged ⚑ in Build and on the Sheet, kept out of the re-selection count, and its note can be edited later. An ordinary pick or Clear drops the override.
  - Keyboard: the search box has the focus; ↑/↓ move, Enter chooses, Esc closes. The open and filter times are measured in the page (`data-open-ms`, `data-filter-ms`).
- **Creation** (`src/ui/builder/CreatePage.tsx`): one page instead of the ten-step wizard.
  - A compact **checklist** (28 px), sticky together with the summary strip below it as one opaque block with a bottom edge, so the page scrolls cleanly under both: Ancestry, Heritage, Background, Class, (Deity), Attributes, Skills, Feats, (Spells), Equipment (optional, dimmed) and Details, each ✓ done, ○ open (with how many) or ⚠, and one click to its part of the page.
  - **Campaign profile** (can be switched), then the **origin cards** (`OriginsBlock.tsx`): ancestry, heritage, background, class and deity, each with what the pick grants as the engine reads it (Hit Points, size, Speed, boosts, flaw, trained skills, the feat it grants), **Rules** for the full text, and the choices it asks for under it.
  - **Attributes** (`AttributeBoostTable.tsx`): every boost in one table, a row per attribute and a column per set (ancestry, background, class key, the free boosts of 1st, 5th, 10th, 15th and 20th level, later ones dimmed as a plan), with the ancestry's flaw, **voluntary flaws**, the resulting modifier with ½ for a partial boost, and **Alternate ancestry boosts** (ticking it clears the ancestry boost picks). A cell can be clicked when the engine's boost sets allow it; otherwise its tooltip says why ("This set already boosts it", "All 4 boosts are placed: clear one first").
  - **Skills, feats and spells:** the rest of 1st level in the timeline's rows. Then **Equipment** (a 15 gp purse: buy, add free, **Return** refunds) and **Details** (the name, what is still open or needs re-selection, **Finish**). **Delete this character…** removes the new character.
  - The new character is written to the library at once (as `new-character.json`, renamed with its name), and every choice is saved as it is made. A new character is at full Hit Points.
- **Play, Sheet and Notes:** Play mode's three tabs. The mode used last, and Play's tab used last, are remembered: a character opens in them, and the Characters page's **Play** button opens Play in the tab used last. The Play and Sheet tabs start with the same numbers, in order of weight: Hit Points, then AC, then the saves with Perception, then Class DC, spell DCs and attack, and Speed, and the attribute modifiers small at the end.
- **Sheet view:** attributes, Hit Points (current / maximum), AC, saves, Perception, skills (with proficiency rank), class DC, spell attack and spell DC for each spellcasting entry, speed and Strikes (attack, multiple attack penalty, damage; a weapon's name opens its rules text). A **Feats & features** card lists every feat by level and every class feature, each opening its rules text; a feat picked anyway is flagged ⚑ ANYWAY and one needing re-selection is marked. Hover, focus or click any number to see its breakdown: base terms, modifier lines (struck through when they don't count, with the reason), overrides, and a separate **Situational** section of conditional lines that are not in the total. Numbers with situational lines are marked ◆. Problems the engine reports (a statistic that failed, content that isn't loaded) are shown on the sheet. Sheet edits are saved at once.
  - **Inventory:**
    - add items or kits (buy or add free);
    - remove items;
    - set how each item is carried (worn, held in one or two hands, stowed, dropped);
    - invest items, up to the limit of 10 (the checkbox is disabled at the limit, and the engine refuses more);
    - Bulk carried against the Strength-based encumbered and maximum limits, with an encumbered / over-maximum badge;
    - coins (click to edit);
    - **places** ([ADR 0013](decisions/0013-spellcasting-class-abilities-inventories.md)): **On person** and each named **storage location** (a house, a ship, the party wagon), switched at the top of the card. **New location…** adds one; **Edit location…** renames it or removes it (only when empty). **Move…** on a line sends it, or part of a stack, to another place, or into or out of a container on the person (a worn backpack's first 2 Bulk is not counted). Coins move between places with **Move coins…**. Only what is on the person counts for Bulk and can be worn, held or invested (an item moved away arrives stowed and not invested). Each place shows what it holds is worth; a location also shows the Bulk kept there and its coins (`docs/screenshots/27-storage.png`).
  - **Actions & abilities** (`src/ui/sheet/AbilitiesCard.tsx`): every action, reaction and free action the character has, from the engine's content-driven action list: the cost glyph (◆ ◆◆ ◆◆◆ ⟲ ◇), traits, encounter / exploration / downtime filter, what gives it, whether it can be used now (dimmed when not, ◆? when it depends on requirements the engine can't test, with the reason), its frequency and the uses left, and the skill it rolls with that skill's breakdown. Basic and skill actions are behind **Basic & skill**. Clicking one opens its text. Companions and familiars (custom entries) are listed below by name with their notes.
  - **Modes & options:** toggles and suboptions from the build and from worn or invested items (an item's daily mode, a stance). They are play state; the sheet's numbers follow them. A toggle's name opens the rules text of the entry it comes from (the item, feat or feature).
  - **Spells** (`src/ui/sheet/Spellcasting.tsx`): one block per spellcasting source: the class's entry, an archetype's (from a dedication), innate spells, each focus pool, rituals, and each staff held or worn (with its charges when it is the one prepared today). Each block has its tradition, preparation, attribute, and its spell attack and DC with their breakdowns, then its spells by rank with the action glyph, a cantrip's auto-heightened rank and "(heightened)" for a spell cast above its own rank. A spell's name opens its details: rank (and the rank it is cast at), traditions, cast, range, area, targets, defense, duration, heightening, the text, and the entry's attack and DC with breakdowns (`23-spell-detail.png`). An arcane prepared entry (a wizard's, a magus's) has **Spellbook…**: keep a spellbook (it starts with the spells prepared now), learn spells from the entry's list into it, or remove them; with a book, prepared slots offer only the book's spells and the spells a feature adds to the list (HB-2's Breathe Frost stays preparable). Without one, the entry prepares from its whole list, as before (`24-spellbook.png`). **Prepare…** opens the build page.
  - Laid out in three columns at desktop width (skills | Strikes, modes, actions | spells), with the inventory below.
- **Play view** (`src/ui/sheet/PlayMode.tsx`): what a session needs, above the fold at 1280×800 (`docs/screenshots/13-play-mode.png`).
  - **Session bar:** **Rest** (Hit Points: the Constitution modifier, at least 1, times the level; fatigued and drained eased; doomed down 1), **Daily preparations…** (a dialog that lists each item's daily mode, each prepared slot and the staff to prepare, with the charges it gets and, for a prepared caster, a slot to expend for more; then refills slots, focus points and daily uses and charges the staff), **Start session** (hero points to 1, per-session uses back), **Undo** / **Redo**, and the save status.
  - **Hit Points:** an amount and a damage type, then **Damage**, **Heal** or **Temp HP**. Damage goes through the character's immunities, weaknesses and resistances (shown as badges), and the last hit's breakdown is shown ("3 fire, weakness fire +1 → 4"). Temporary Hit Points absorb damage first. **Dying**, **wounded** and **doomed** have steppers; damage to 0 Hit Points makes the character dying by the rules, and the recovery-check buttons (critical success to critical failure) move the dying value. Hero and focus points are pips with **Spend** and **Refocus**.
  - **Conditions:** add any condition, with a value where it has one. A condition's name opens its rules text (`28-entry-detail.png`). Each condition lists what it does to the sheet, grouped ("−2 status: Armor Class, saves, Perception, …"), and every number on the page follows.
  - **Strikes**, **Modes & options**, and **Uses & resources:** innate spells' daily casts, items' and abilities' per-day uses, and **Tracked resources…** for anything else (a name and a maximum, such as a homebrew pool), each with pips.
  - **Tabs** for the long lists: **Spells** (the same blocks as the sheet, with slots per rank, curriculum or font pools apart; click a filled pip to spend and an empty one to refund). **Cast** pays for a spell with what casts it: a prepared spell's own slot (the play state records which prepared spell was cast; it is struck through, with **Undo** to take the cast back, and daily preparations bring it back), a spontaneous rank slot, a Focus Point, an innate spell's daily use or a staff's charges (a spontaneous caster picks the charges or 1 charge and one of its own slots of the spell's rank or higher: "Cast Breathe Fire from Staff of Fire (1 charge and a rank 2 Sorcerer slot)"); cantrips are at will and rituals are listed (`25-play-spells.png`). **Actions** (the actions card above, with **Use** spending a daily use; `26-play-actions.png`), **Skills** (a compact list: name, rank and value side by side in fixed columns), **Items** (each name opens the item's facts and text) and **Log** (every play action, newest first: "Cast Force Barrage (rank 1 Wizard slot)"). The tab is remembered.
  - **Undo / redo** (in the header): each play action and build edit keeps the character before it (the last 100, this session only).
  - **Saving:** play edits are written 0.6 s after the last one (debounced), and before the window closes. A play version is kept in the history at most every 15 minutes, so a long session doesn't push the build versions out.
- **Campaign profiles** (`src/ui/profiles/ProfilesPage.tsx`, [ADR 0012](decisions/0012-campaign-profiles.md)): a profile is the books, homebrew and optional rules a group of characters is built with; every character belongs to one, and one profile is the default for new characters.
  - **Books** by name, with a short description, what each adds (ancestries, classes, feats, spells, items…) and its licence. Remaster books and legacy (pre-Remaster, OGL) books are listed apart; legacy books can be ticked only with **Allow legacy content** on (off by default).
  - **Homebrew packs:** which packs the profile allows, and below them the library's packs themselves (this was a separate Homebrew page before ADR 0017): every pack in the library's `homebrew/` folder (the path is shown), whether it is loaded or not, with its entry counts and problems as **file › entry › path: message**; a pack that failed can't be allowed. **Reload homebrew** reads the folder again and recomputes open sheets and builds. **Import sample (Our Campaign Homebrew)** copies the shipped sample sources (the HB-1 to HB-5 test cases, `content/homebrew-examples/our-campaign/`) into `homebrew/our-campaign/`. A help line says how to add a pack: a compiled `*.json` or a folder of sources with a `pack.yaml`, then Reload. The character file records its profile's homebrew in `character.packs`.
  - **Optional rules:** Free Archetype, Automatic Bonus Progression, Proficiency without Level, Gradual Ability Boosts, Dual Class and Ancestry Paragon, all off by default. All six are supported; a rule found incomplete would be shown disabled as "Not supported yet".
  - **House rules:** free text.
  - **New campaign profile**, **Duplicate…**, **Delete…** (a profile with characters moves them to another one first), **Make default for new characters**, and **Locked**: a locked profile can't be changed until it is unlocked.
  - **Saving:** the name, house rules and default are saved as they are typed (0.6 s after the last key). Books, homebrew, legacy content and rules are saved at once on a profile no character uses. On a profile with characters they are held in a "Changes not applied yet" bar with **Undo changes** and **Check and apply…**.
  - **The impact check:** **Check and apply…** works out every character of the profile under the proposed profile in the engine worker. Per character it lists the numbers that change (before → after), picks that would need re-selection, choices gained and lost, and new problems; **Apply to the profile** or **Cancel**. Picks from content a profile no longer allows are kept and flagged, never deleted.
- **Notes view** (`src/ui/notes/NotesView.tsx`): saved in the character file as it is typed (0.8 s after the last key, and when the field loses focus).
  - **Note sections:** Backstory, Appearance, Personality, Allies and contacts, Session notes to start with; add, rename and delete sections.
  - **Manual adjustments:** a label, what it changes (any of the character's statistics, or a group: all saves, skill checks, attack rolls, Strike damage, speeds), a value, a bonus type (circumstance, status, item, untyped) and a note. They are real modifiers: the stacking rules apply, they show in breakdowns as "Manual: <label>", and they can be switched off and on or removed. An adjustment whose target the character doesn't have is shown with the problem.
  - **Custom entries:** abilities, actions, items, features or notes that aren't in any book: a name, text, traits and an action cost. Text only.
  - **Notes on picks and items:** the ✎ button beside a chosen pick on the build page or an item in the inventory; all of them are listed here.
- **Open at start-up:** one character can be marked **Open this character when the app starts** (card menu or header menu). The app then opens it on launch, in the mode last used (Play the first time), and in Play in the tab last used. Without one, the app starts on the Characters page. The mark is kept in `library.json` and follows a rename; deleting the character clears it.
- **Help text** (`src/ui/help.tsx`): app concepts have one short line under their title, and an (i) beside it opens a few more sentences: campaign profiles, books, legacy content, homebrew, optional rules (each rule has its own line), house rules, locking, the two modes and Play's tabs, manual adjustments, custom entries, notes, history, undo, tracked resources, uses, start-up and storage.
- **Rules text on click** (`src/ui/EntryDetail.tsx`): a content name in the inventory, the shop, the spellbook, Play's Items tab and the conditions opens the entry's facts (items: price, Bulk, hands, and weapon, armour and shield numbers) and rules text. Spells, actions and the builder's options already did.
- **Settings:** the library location, a link to the campaign profiles (books, homebrew and optional rules are chosen there), and diagnostics (time to first sheet and content-load timings).
- **About & licences:** renders `content/NOTICE.md`, `CONTENT-LICENSES.md`, `THIRD_PARTY_NOTICES.md` and `LICENSE`. The Paizo Community Use notice is shown in full there and on the first-run screen, and summarised in the footer of every screen.

- **Settings:** also **Appearance**: Dark (the default), Light or Follow system. This is an app setting kept by the webview, not in a character or the library.

**Not yet:**
- **Companions, familiars and eidolons** are named entries with notes; their stat blocks are not computed (engine backlog).
- A spellbook is offered for arcane prepared entries; the content has no flag for which casters keep one.
- **Innate spells** that aren't cantrips are counted as once a day, because the content gives no frequency for them.
- **Undo** lasts for the session only.
- The homebrew editor ([ux-direction.md](ux-direction.md)).
- Dual Class with two spellcasting classes, and optional rules combined (ABP with PWoL), are not covered by tests yet.

### How state is kept

Characters live in the engine worker (an in-memory repository). The store (`src/state/app-store.ts`) sends each edit to the engine first, which refuses what the rules don't allow, and only then writes the file:

- **sheet edits** (inventory, coins, modes) are written at once;
- **play edits** (Hit Points, conditions, slots, points, uses) and **build edits** (choices, overrides, level, name on the creation page) are written 0.6 s after the last one;
- **notes** 0.8 s after the last key, and **campaign profiles** and **settings** as they change (a profile's content waits for **Check and apply…** when characters use it);
- a **new character** is written when the creation page opens;
- everything pending is flushed when the window closes or the page hides.

The header's save status shows where the open character stands; a failed write says why and the change stays in the engine, so the next edit tries again. Each edit, build or play, is one step in the session's undo log.

Edits run one at a time in a queue, so each reads the version the previous one wrote. The engine refuses impossible play actions (casting from an empty slot, spending a point there isn't), and the refusal is shown.

## Library folder

```
<library>/
  library.json                 { "version": 3, "defaultProfile": "default", "startCharacter": "tilly.json", "profiles": [{ "id": "default", "name": "Default",
                                 "books": [...], "legacyContent": false, "homebrew": [...], "rules": {...}, "locked": false, "notes": "" }] }
  characters/<name>.json       one Pioneer character file per character, plus our "manager" member
  characters/.history/<name>/  the last 10 versions of each character file (timestamped .json)
  homebrew/<pack>.json         compiled homebrew packs: { "pack": { id, title, publisher, license: "homebrew" }, "entries": [...] }
  homebrew/<pack>/pack.yaml    homebrew sources (docs/homebrew-format.md), with one or more YAML/JSON entry files
```

- **`library.json`** is version 3: version 2 added campaign profiles (ADR 0012), and version 3 the optional `startCharacter`, the file name of the character to open at start-up (ADR 0017). A version 2 file is upgraded on read and written back. A version 1 file (`{ "version": 1, "books": [...] }`) is upgraded too: its books become the Default profile, which also allows every homebrew pack the characters used, and the file is written back. A newer version is refused, not overwritten.
- **Character files** use Pioneer's character format (`"format": "pioneer-character"`), with one member of ours at the top level: `manager` (`{ schemaVersion: 2, profile, notes: [{ id, title, text }], entryNotes: { "slot:…" | "item:…" | "entry:…" | "custom:…": text }, customEntries: [...] }`; version 2 added the `companion` and `familiar` custom entry kinds, and a version 1 member reads unchanged). It is split off before Pioneer reads the file. A file without it is upgraded into the default profile (Pioneer's own notes, appearance and personality text become note sections); a newer `schemaVersion` is refused. The character itself is Pioneer schema 34: storage locations (31), the prepared spells cast today (32) and spellbooks (33) were added in [ADR 0013](decisions/0013-spellcasting-class-abilities-inventories.md), and picks made anyway (34, `build.pickOverrides`) in [ADR 0018](decisions/0018-build-mode-timeline-and-picker.md). Manual adjustments are Pioneer custom effects in the character itself. It names each content entry by pack and slug, for example `{ "source": "player-core", "slug": "class:fighter" }`, so a file works in any library with those books. Older character schema versions are upgraded on read.
- **Saving is atomic.** The new text is written to `<name>.json.tmp`, then renamed over the file, so a crash leaves the old file or the new one, never half of one. Before a file is replaced or deleted, its previous text is copied into `characters/.history/<name>/`. Only the last 10 versions are kept, and saving unchanged text writes nothing. Play saves keep a version at most every 15 minutes, build saves at most every 5 (a write made at once, such as a sheet edit, a rename or a restore, always keeps one).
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
| `bun run e2e` | Drives the production build in Chromium with Playwright and writes screenshots to `docs/screenshots/` (1280×800; `SHOT_SCALE=2` for sharper ones, `SHOTS` for another folder). It rolls three random characters from the ⋯ menu, imports a file, and opens Play's Sheet tab (`switchMode` in `e2e/harness.mjs` uses the header's Build | Play switch and Play's tabs). Run `bun run build` first; it needs Playwright with Chromium installed. |
| `bun run e2e:builder` | The builder end to end: it imports the sample homebrew, then creates a level-1 Gnome Wizard on the creation page (Our Campaign Homebrew enabled): the origin cards, the boost table, the checklist and the picker. Its five prepared cantrips must all differ, and another cantrip slot must list the four prepared elsewhere as not eligible, saying why. It levels the character to 5 from the timeline's ghost level, with the HB-2 feat (Frostbreath Lineage), and prepares its spell (Breathe Frost). It adds, wears and invests the HB-3 slime and switches its mode, checking that Deception changes (+1 → +8 → +1). Homebrew is imported and allowed in the campaign profile editor, and nothing is saved by hand: it waits for the header's "Saved". Finally it duplicates, renames and deletes a character. It reports how long each pick, each picker opening and each boost took. Writes screenshots 09–12. Cells and the picker are driven through `e2e/build.mjs`. |
| `bun run e2e:build-mode` | Build mode end to end (`e2e/build-mode.mjs`) on a random level-1 character: the ghost level, the open-choices line and the Build button's count in Play, the picker's scope tabs, a filter token removed, search over rules text, the collapsed Not eligible group with reasons, **Pick anyway** with a note (flagged on the cell and on the Sheet), keyboard choosing, planning level 3, reaching it and lowering the level again, **Next ▸**, then the Sheet's Feats & features card and a Strike's weapon text. One light-theme check. Prints the picker's open and filter times and the pick times. Writes screenshots 29–34 at 1280×800. |
| `bun run e2e:profiles` | Campaign profiles end to end (`e2e/profiles.mjs [count]`, default 8): imports generated characters at levels 1–20 (`e2e/make-profiles-fixture.ts`), turns on PWoL and Free Archetype in the Default profile through the impact check (and times it), checks AC drops by the level, the timeline shows the free archetype slots (listed in the open-choices line) and the level-4 slot's picker offers dedications, locks and unlocks, takes a book away and cancels, makes a second profile, moves a character into it and deletes it with the reassign. Then notes, a custom entry and a manual adjustment seen in the AC breakdown, switched off and on; the header's Notes button opens Notes from Build; the character is marked to open at start-up, and a restart opens it by itself, in Play's Sheet tab (the tab last used), with it all kept. One light-theme shot. Writes screenshots 16–21 at 1280×800. |
| `bun run e2e:play` | Play mode end to end, on a fixture (`e2e/make-play-fixture.ts`: a level-1 gnome wizard with the sample homebrew and the slime worn): fire damage against a weakness, frightened 2, casting, focus and hero points, Rest, daily preparations with the slime's mode, the log, undo and redo, a condition's rules text and a mode's (the slime's entry), then a restart (`?persist` keeps the in-browser library) with the character marked to open at start-up, opening by itself with everything still there, and restoring a version from the history. Writes screenshots 13, 14 and 28. |
| `bun run e2e:spells` | Spellcasting, abilities and storage end to end, on a fixture (`e2e/make-spells-fixture.ts`: a level-5 gnome Wizard with HB-2's Frostbreath Lineage, a Witch Dedication, a familiar and some gear): one block per source with attack and DC, Breathe Frost's details with breakdowns, keeping a spellbook and learning Grease, casting a prepared spell from its slot and taking it back, preparing the Staff of Fire at daily preparations and casting from it, using Drain Bonded Item, and moving part of a stack to a new storage location, timing each. One light-theme shot. Writes screenshots 22–27 at 1280×800. |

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
| Builder in Chromium, before the Build redesign | 56 picks (click → the slot shows it): **median 145 ms, p90 230 ms, max 311 ms**. Options listings: median 37 ms, p90 47 ms, max 152 ms. The whole run takes 24 s (was about 52 s). The slowest picks wait behind the sheet being worked out again. Engine side, a spell slot's options went from 400–635 ms to 28–98 ms: slot content and the build timeline are cached, and the domain reads a slot's skill slot and boost sets once per document. About 30% of what remains is schema parsing inside rule evaluation. |
| **Build mode** in Chromium (2026-12-18, `e2e/builder.mjs`, Gnome Wizard 1→5 with homebrew) | 45 picks (double-click → the cell shows the pick), three runs: **median 238–270 ms, p90 296–368 ms**, max 353–921 ms (the slowest is the first pick after the class, cold). Picker opening (click a cell → options listed): median 129–136 ms, p90 160–253 ms. Boost table (click → checked): median 204–209 ms. A run takes 34–37 s. In `e2e/build-mode.mjs` (a level 2–4 Barbarian), three runs: picks median 243–252 ms; the picker's list painted 50–95 ms after the click, measured in the page; a filter or search repaints in 13–26 ms. Engine side (bun, level-8 Wizard): an edit about 55 ms, then the build view about 110 ms after a change (the domain's feat slot reads about 30 ms and its level timeline about 46 ms; the rest is cached), 5–10 ms when nothing changed. No main-thread task over 50 ms during a pick. The picks are slower than the earlier measurement above (median 145 ms, on an older engine and UI). The redesign's own additions to the build view (categories, parents, overrides, the boost table, the level summaries) measure under 5 ms, so most of a pick is the edit and the domain's slot reads after it; the cause of the difference was not tracked down (open item). |
| Build mode, slot reads shared (2026-12-18, same flow) | Measured in the page (the double-click event to the cell's new selection painted; 24–25 level-1 picks of the Gnome Wizard, three runs each): **median 153–162 ms, p90 188–202 ms**, against 164–180 and 192–209 for the code before, on the same machine the same day. The worker's build view after a pick: median 35–38 ms (59–63 before); the edit about 10 ms; the sheet about 35 ms, asked after the build view. The rest is React's render and layout (a long task of about 50 ms). `e2e/builder.mjs`'s figure adds Playwright's click and polling: picks median 202–229 ms, p90 254–299 ms over 8 runs (218–237 and 251–287 for the earlier code that day, so the earlier row's figures were partly a slower machine). Engine side in bun (level-8 Wizard): the build view 76–87 ms median after a change (107–130 before). `characterSlots` and the prepared slot statuses are read once per document; a prepared slot's options are cached by what they depend on. |
| **Profile impact check** in Chromium (`e2e/profiles.mjs`, PWoL + Free Archetype on, generated characters at levels 1–20) | **8 characters: 1.2–1.3 s** in the worker (1.35 s click → report shown); **20 characters: 2.8–3.3 s**. In bun (unit test), 4 characters at levels 1/3/5/7: 0.94 s cold, 0.53 s warm. Each character is worked out in full under the proposed profile. |
| Play mode in Chromium (`e2e/play.mjs`), click → repaint | 2026-12-18, with Play also reading the build for the Build button's count (the sheet is asked for first), two runs: damage 206–265 ms, a condition 200–215 ms, casting 147–153 ms, focus 145–148 ms, hero points 129–131 ms, Rest 224–233 ms, daily preparations 222–248 ms, undo/redo 148–167 ms. Before: damage 230–270 ms, a condition 200–290 ms, casting about 160 ms, focus 80–130 ms, hero points 110–150 ms, Rest 195–370 ms, daily preparations 220–275 ms, undo/redo 110–160 ms. |
| Spellcasting, abilities and storage in Chromium (`e2e/spells.mjs`, level-5 Wizard with a Witch Dedication), click → repaint | Casting a prepared spell (its slot recorded) 120–145 ms, taking the cast back about 120 ms, using an ability's daily use about 135 ms, moving 4 of 10 torches to a storage location about 125 ms. Engine side (bun): the action list 50–100 ms. |
| Free Archetype slot options (`e2e/profiles.mjs`, level-9 Champion, level-4 slot) | 90 ms click → 15 dedications listed. |

## Layout of `apps/desktop`

```
scripts/bundle-content.ts   build-time content bundles (validated with the engine's schemas)
src/engine/                 worker side: DesktopEngine, content and homebrew loading, view models (sheet, build slots
                            and options, inventory, rich text), English messages, worker + client
src/storage/                StorageAdapter interface, Tauri and in-memory adapters
src/state/                  Zustand store (routing, library, sheets, metrics), library.json schema
src/ui/                     pages and components (Mantine); builder/ (creation page, Build timeline, level sections, cells,
                            the shared picker, boost table, origin cards, summary strip), sheet/ (vitals, feats & features,
                            Play mode, inventory, shop, modes, spells, daily preparations), profiles/ (profiles page, impact
                            report, book descriptions, homebrew packs), notes/ (Notes view, entry notes), character/
                            (the character header), help.tsx (help texts), EntryDetail.tsx (rules text on click)
src-tauri/                  Rust shell: plugins, capabilities, config, icons
e2e/                        Playwright drivers (drive.mjs, builder.mjs, build-mode.mjs, play.mjs, profiles.mjs, spells.mjs),
                            shared harness, Build-mode helpers (build.mjs), fixture makers
```

## Screenshots

These are in `docs/screenshots/`:

- `01-first-run.png` to `06-about.png`: the browser preview, driven by `e2e/drive.mjs`.
- `09-wizard-attributes.png`: the creation page's boost table with the checklist and summary strip above it (the key attribute marked).
- `10-level-up.png`: Build at level 5: the ghost level 6, level 5's class feature, boost column (Intelligence +4 with a partial boost), the HB-2 feat and the new spell slots.
- `11-inventory-modes.png`: the sheet's spells, modes (the slime's daily mode) and inventory (Bulk, invested 1/10).
- `12-homebrew.png`: the campaign profile editor's **Homebrew packs** tab after importing the sample and allowing it.
- Shots 09–12 are driven by `e2e/builder.mjs`.
- `13-play-mode.png`: Play mode after damage, frightened 2 and a cast; `14-daily-preparations.png`: the daily preparations dialog. `28-entry-detail.png`: a condition's rules text, opened from its name. All three are driven by `e2e/play.mjs`.
- `16-profiles.png`: the profile editor's books, Remaster and legacy apart (`16-profiles-light.png`: the same in the light theme); `17-profile-impact.png`: the impact check for turning on PWoL and Free Archetype; `18-timeline.png`: the Build timeline of a level-9 champion with the new Free Archetype slots open; `19-characters-by-profile.png`: the character list grouped by profile; `20-notes.png`: the Notes view with a section, a manual adjustment and a custom entry; `21-manual-adjustment.png`: "Manual: GM ruling: river blessing" in the AC breakdown. Driven by `e2e/profiles.mjs` at 1280×800.
- `22-spellcasting-sheet.png`: the sheet's spells, one block per source (Witch archetype, focus pools, Wizard class) with attack and DC (`22-spellcasting-sheet-light.png`: the light theme); `23-spell-detail.png`: Breathe Frost (HB-2) with the Wizard's attack and DC breakdowns; `24-spellbook.png`: the Wizard's spellbook; `25-play-spells.png`: a prepared Force Barrage cast from its slot, struck through with Undo; `26-play-actions.png`: the Actions tab with Drain Bonded Item's daily use and the familiar; `27-storage.png`: torches kept in a storage location. Driven by `e2e/spells.mjs` at 1280×800.
- `29-build-timeline.png`: Build at level 2 with the open-choices line, the ghost level 3 and level 1 folded (`29-build-timeline-light.png`: level 4 in the light theme); `30-picker-not-eligible.png`: the picker with the Not eligible group open, a reason per row and the unmet prerequisite in the detail; `31-pick-anyway.png`: a feat picked anyway, flagged in its cell; `32-plan-ahead.png`: level 3 planned ahead (a planned feat, a skill increase still to plan); `33-picker.png`: **Next ▸** opening the picker on a skill increase (`33-picker-light.png`: a feat picker in the light theme); `34-sheet-features.png`: the Sheet's Feats & features card with the override flagged, and a Strike's weapon name as a link. Driven by `e2e/build-mode.mjs`.
- Screenshots 01–06, 09–14 and 16–34 are in the dark theme at 1280×800, retaken for Phase 6 part 2 (Build mode).
- `07-tauri-linux-sheet.png` and `08-tauri-linux-diagnostics.png`: the Linux release build under Xvfb, using the real GTK folder dialog and a real library folder.
- `15-tauri-linux-play.png`: the Linux release build in Play mode, right after **Random character…** wrote a new file to a real library.
- 07, 08 and 15 come from the Linux release build and show the app before Phase 6 (the old top bar and sheet header); they are retaken with the next release smoke test.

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
