# Stack Choice & Effects/Modifiers Framework: PF2e Remastered Character Builder

Date: 2026-12-17. This builds on `../PF2e Remastered character tool options/rules_engine_architecture.md`, which already covers in depth the Foundry pf2e Rule Elements, Wanderer's Guide (WG) operations, PF2e chassis math, and a first-pass DSL. This file adds three things:
- (1) A serious language/stack comparison with current (late-2026) facts.
- (2) A wider survey of TTRPG/game "effects" designs: PCGen, Aurora, Fight Club 5e, Foundry core Active Effects, D&D Beyond, Hero Lab, Unreal GAS, Unity stat systems, incremental computation, rule engines, and safe expression languages.
- (3) A concrete effects-framework design with JSON examples.

Labels: **[Fact]** is sourced (URL given). **[Measured]** is something I counted myself in local clones. **[Inference]** / **[Rec]** is my judgment.

Local evidence used:
- `foundryvtt/pf2e` sparse clone at `b81a14a9` (2026-12-16), feats + classes packs only, in `/tmp/engine/pf2e`.
- `wanderers-guide` clone in `/tmp/engine/wg`.
- `PCGen/pcgen` sparse clone at `0e01fe87` (2026-12-13).
- `AuroraLegacy/elements` (2026-11-02).
- `vidalvanbergen/FightClub5eXML`.
- `tranek/GASDocumentation` README.

---

## Part 1: Language & stack

### 1.1 Requirements that drive the choice
- Desktop-first, cross-platform (OS unknown), local plain files that are easy to back up and diff, no server.
- Dense, complex UI: builder wizard, sheet with breakdown popovers, searchable catalogues of thousands of entries, a form-based homebrew editor, and a raw JSON/YAML editor with schema autocomplete.
- Source data is JSON. Both reference implementations, Foundry pf2e (Apache-2.0) and WG (GPL-3.0), are **TypeScript**.
- All code will be written by an AI agent, possibly in parallel lanes. The stack therefore needs:
  - mainstream, stable idioms with huge training coverage;
  - strong static types and fast tests, so mistakes are caught mechanically;
  - few moving parts.
- MIT / permissive licensing; mobile and web reach later is a bonus.

### 1.2 Facts gathered
- **TypeScript ubiquity.** GitHub Octoverse 2025: TypeScript overtook Python and JavaScript in Aug 2025 to become the #1 language on GitHub; GitHub attributes this partly to AI-assisted development. — [GitHub blog](https://github.blog/news-insights/octoverse/octoverse-a-new-developer-joins-github-every-second-as-ai-leads-typescript-to-1/) **[Fact]**
- **Tauri 2 file system.** `@tauri-apps/plugin-fs` provides:
  - `readTextFile`, `writeTextFile`, `readDir`, `mkdir`, `rename`, `remove`, `stat`;
  - `watch`/`watchImmediate` behind the `watch` Cargo feature.
  - Access is capability- and scope-gated, e.g. `$APPDATA/**`, `$DOCUMENT/**`; "Permissions alone do not grant a scope"; `..` traversal is rejected.
  - — [v2.tauri.app/plugin/file-system](https://v2.tauri.app/plugin/file-system/) **[Fact]**
- **Tauri 2 dialog and persisted scope.** The dialog plugin `open({directory:true})` provides a folder picker on desktop (not mobile). The persisted-scope plugin "save[s] filesystem and asset scopes and restore[s] them when the app is reopened", so a user-chosen library folder can be remembered. — [dialog](https://v2.tauri.app/plugin/dialog/), [persisted-scope](https://v2.tauri.app/plugin/persisted-scope/) **[Fact]**
- **Tauri WebViews.**
  - Windows: WebView2 (evergreen Chromium).
  - macOS: WKWebView, updated only with the OS.
  - Linux: WebKitGTK, version per distro.
  - So rendering and features differ by platform. — [webview versions](https://v2.tauri.app/reference/webview-versions/) **[Fact]**
- **Tauri on Linux has known graphics issues** with WebKitGTK, mostly NVIDIA/DMABUF: blank windows, flicker, Wayland "Error 71". The workarounds are env vars such as `WEBKIT_DISABLE_DMABUF_RENDERER=1`. — [Tauri Linux graphics issues](https://v2.tauri.app/develop/debug/linux-graphics/) **[Fact]**
- **Tauri E2E testing.** WebdriverIO + `@wdio/tauri-service` works on Windows, Linux and macOS (embedded WebDriver plugin). "Browser mode" runs the frontend in Chrome against Vite with mocked `invoke()`. — [Tauri WebDriver docs](https://v2.tauri.app/develop/tests/webdriver/) **[Fact]**
- **Size and memory, Tauri vs Electron.** These are blog-level, not controlled benchmarks:
  - An 8.6 MiB Tauri installer vs 244 MiB Electron for the same app.
  - ~172 MB vs ~409 MB RAM with 6 windows on macOS.
  - Typical Tauri installers are 2–15 MB; Electron is 80–200+ MB.
  - — [gethopp dev.to](https://dev.to/gethopp/tauri-vs-electron-performance-bundle-size-and-the-real-trade-offs-1el4), [devtoolpicks dev.to](https://dev.to/devtoolpicks/tauri-vs-electron-for-indie-hackers-in-2026-honest-comparison-o0e) **[Fact, low-quality sources]**
- **Electron.** Current stable is 45.3.x (Chromium 156, Node 24.22), Nov 2026. The latest 3 majors are supported. It bundles Chromium, so rendering is identical everywhere. — [releases.electronjs.org](https://releases.electronjs.org/) **[Fact]**
- **Pure browser (PWA) storage.** `showDirectoryPicker` (File System Access API) is Chromium-only. Firefox's position is negative and Safari is "oppose (security)". The fallback is `<input webkitdirectory>` (read-only import) or IndexedDB. — [web-features explorer](https://web-platform-dx.github.io/web-features-explorer/features/file-system-access), [web.dev](https://web.dev/articles/files/open-a-directory) **[Fact]**
- **Frameworks (State of JS 2025).** React usage is ~84% with notable pain points; Solid has had the highest satisfaction for 5 years running; the landscape is stable. — [2025.stateofjs.com front-end frameworks](https://2025.stateofjs.com/en-US/libraries/front-end-frameworks/), [InfoQ](https://www.infoq.com/news/2026/03/state-of-js-survey-2025) **[Fact]**
- **Svelte 5 and LLMs.** Svelte now ships an official MCP server with a `svelte-autofixer` and a Claude Code plugin/skill "to instruct the LLM on how to properly write Svelte 5 code". This is an implicit admission that LLMs drift to Svelte-4 syntax. — [svelte.dev/docs/ai/mcp](https://svelte.dev/docs/ai/mcp), [svelte.dev/docs/mcp/plugin](https://svelte.dev/docs/mcp/plugin) **[Fact]** / **[Inference]**
- **Mantine vs shadcn/ui** (both MIT).
  - Mantine is a 100+ component package with a built-in form library, date pickers and more. It is often preferred for data-dense dashboards and internal tools.
  - shadcn/ui is copy-in Radix + Tailwind, preferred for owning and customising markup.
  - Mantine-compatible data tables (`mantine-datatable` v8, TanStack Table) exist.
  - WG itself uses React + Mantine (per prior notes).
  - — [designrevision](https://designrevision.com/compare/mantine-vs-shadcn), [dev.to devforgedev](https://dev.to/devforgedev/why-i-chose-mantine-over-shadcnui-for-every-dashboard-project-5fd0), [mantine-datatable](https://icflorescu.github.io/mantine-datatable/) **[Fact, opinion-grade]**
- **Zod 4 JSON Schema.** Zod 4 has native `z.toJSONSchema()` (draft 2020-12 by default, `.meta()` for titles and descriptions). `zod-to-json-schema` is no longer maintained as of Nov 2025. — [zod.dev/json-schema](https://zod.dev/json-schema), [npm zod-to-json-schema](https://npmjs.com/package/zod-to-json-schema) **[Fact]**
- **AutoForm** (vantezzen) generates forms from zod schemas, with UI adapters for Mantine, shadcn, MUI, Ant and Chakra. It describes itself as for "internal tools and simple forms", not a full form builder. — [github.com/vantezzen/auto-form](https://github.com/vantezzen/auto-form) **[Fact]**. Zod-v4 compatibility is unverified.
- **Editor bundle size.** Monaco was 2.4 MB (Sourcegraph) / 5 MB gz incl. extras (Replit) vs CodeMirror 6 at ~1.3 MB gz with everything. Monaco has built-in JSON-schema language services. — [Sourcegraph](https://sourcegraph.com/blog/migrating-monaco-codemirror), [Replit](https://replit.com/blog/codemirror) **[Fact]**
- **Avalonia 12** is out (.NET 10, SkiaSharp 3). Desktop is solid; WebAssembly/mobile are "experimental"; Blazor support was removed. — [avaloniaui.net/wasm](https://avaloniaui.net/platforms/wasm), [github avaloniaui](https://github.com/avaloniaui/avalonia) **[Fact]**
- **Compose Multiplatform** web (Wasm) went Beta in 1.9.0 (Sep 2025). — [JetBrains blog](https://blog.jetbrains.com/kotlin/2025/09/compose-multiplatform-1-9-0-compose-for-web-beta/) **[Fact]**
- **expr-eval** (a popular JS expression evaluator) has **CVE-2025-12735** (CVSS 9.8, code injection via crafted context) and **CVE-2025-13204** (prototype pollution). It is a cautionary example: do not pull in a general "safe eval" library casually. — [NVD CVE-2025-12735](https://nvd.nist.gov/vuln/detail/CVE-2025-12735), [CERT VU#263614](https://kb.cert.org/vuls/id/263614) **[Fact]**

### 1.3 Comparison

Scores run 1–5, with 5 the best for this project. **[Inference]**

| Criterion | **TypeScript + React, Tauri 2 shell** | TS + React, Electron shell | TS PWA only (browser) | Rust core (+WASM) + TS UI | C#/.NET (Avalonia) | Kotlin Multiplatform (Compose) | Python (Qt/PySide, NiceGUI…) |
|---|---|---|---|---|---|---|---|
| Fit with JSON data & TS reference code (Foundry/WG) | 5 (same language, port logic 1:1) | 5 | 5 | 3 (port TS→Rust, serde types) | 3 | 3 | 3 |
| AI-written code reliability (corpus, types, idiom stability) | 5 | 5 | 5 | 4 (borrow checker catches a lot but slows iteration) | 4 | 3 (smaller corpus, Compose idioms churn) | 3 (dynamic; GUI idioms weaker) |
| Plain files on disk (characters/homebrew as JSON/YAML) | 5 (fs plugin, folder picker, watch) | 5 (Node fs) | 2 (IndexedDB; FS Access Chromium-only) | 5 via Tauri | 5 | 5 | 5 |
| Desktop footprint | 5 (≈5–15 MB) | 2 (≈100–250 MB) | 5 (none) | 5 | 3 (self-contained .NET ≈ 60–100 MB) | 2 (JVM) | 2 (bundled interpreter) |
| UI richness for dense builder + forms + code editor | 5 (web ecosystem: Mantine, TanStack Table/Virtual, CodeMirror/Monaco) | 5 | 5 | 5 (UI is still TS) | 3 | 3 | 2–3 |
| Testing ergonomics | 5 (Vitest, fast-check, Playwright on web build) | 5 | 5 | 4 (two toolchains) | 4 | 3 | 4 |
| Cross-platform consistency | 4 (WebKit vs Chromium differences; Linux/NVIDIA quirks) | 5 | 4 | 4 | 4 | 4 | 3 |
| Later web/mobile reach | 5 (same app as PWA; Tauri 2 mobile exists) | 3 (desktop only; web build still possible) | 5 | 4 | 2 | 4 | 1 |
| Long-term maintainability / bus factor | 5 | 5 | 5 | 3 (two languages) | 4 | 3 | 3 |

**Why not a Rust core?** The rules engine is CPU-trivial: tens of thousands of simple operations per recompute. Performance gives no reason for Rust. Porting Foundry/WG logic from TS into Rust adds friction and a WASM boundary with serialisation glue. It also halves the useful reference material. Tauri's Rust side would be ~20–50 lines of boilerplate (plugin registration), so the AI need not write meaningful Rust. **[Inference]**

**Why not Svelte or Solid?** Both are technically lovely and give smaller bundles. React wins on three counts:
- the largest training corpus and the most stable idioms for AI-written code;
- the deepest component ecosystem for dense data UIs;
- WG's React + Mantine UI as a pattern reference. WG is GPL, so we read it but do not copy it.

Svelte's need for an autofixer MCP to keep LLMs on Svelte 5 is a real (if small) risk for an all-AI codebase. **[Inference]**

### 1.4 Recommendation [Rec]

**Shape:** a TypeScript (strict) pnpm monorepo. The engine is a pure TS library, the UI is React + Vite, and Tauri 2 is the desktop shell. The same UI also builds as a browser/PWA target with a different storage adapter.

```
pf2-builder/
  packages/
    schema/      zod schemas (content, effects, character) → TS types + generated JSON Schema
    engine/      pure TS, zero UI/DOM deps: content index, predicate eval, expression eval, derive(), stacking, validators
    content-tools/ Node scripts: Foundry pf2e pack → our format converter; pack builder; search index builder; validators (CI)
    storage/     StorageAdapter interface + TauriFsAdapter (plain files) + IndexedDbAdapter (+ optional FS Access adapter)
    app/         React 19 + Vite + Mantine (+ mantine-datatable / TanStack Table+Virtual) + Zustand (or Jotai) + CodeMirror 6 (json-schema) or Monaco
    desktop/     Tauri 2 shell (fs, dialog, persisted-scope plugins); ~no custom Rust
  content/
    core-remaster/   generated official pack(s) (not hand-edited)
    legacy/          optional pre-Remaster pack(s)
  tests/golden/      reference characters + expected derived numbers
```

- **Storage layout (Tauri):** the user picks a "Library" folder containing:
  - `characters/<slug>.json`, one per character, stable key order and pretty-printed so diffs are clean;
  - `homebrew/<pack-id>/pack.yaml` plus `*.yaml` entity files (YAML for human editing, with comments preserved via the `yaml` package);
  - `settings.json`.
- Official content is bundled read-only inside the app; an optional user override folder can hold newer packs.
- **Validation:** zod is the source of truth. `z.toJSONSchema()` emits the JSON Schemas that drive editor autocomplete and VS Code `$schema` support for hand-editing.
- **Search:** MiniSearch or FlexSearch over the bundled catalogue.
- **Tests:**
  - Vitest unit tests for the engine;
  - fast-check property tests for stacking, predicates and expressions;
  - golden characters (pregens / Pathbuilder exports) asserting every derived number;
  - Playwright against the web build for UI flows;
  - optional WebdriverIO for the Tauri binary.
- **Workflow for parallel AI lanes:** the engine is pure functions with typed I/O, so lanes can work independently:
  - schema;
  - engine-core;
  - content converter;
  - UI-builder;
  - UI-sheet/play;
  - homebrew editor.
  The contracts are the zod schemas plus golden tests.
- **Alternatives / fallbacks:**
  - If Tauri's Linux WebKitGTK quirks bite, or pixel-identical rendering is wanted, swap `desktop/` for an Electron shell. The app code is untouched thanks to the storage adapter. Cost: ~100–200 MB installer.
  - A pure PWA works today on any browser (IndexedDB plus import/export), with no install. It is good for a quick start or for sharing with a group, but plain-file storage is Chromium-only.
  - Svelte 5 + Skeleton/shadcn-svelte is viable if the user prefers it. It is not recommended for an all-AI codebase.
- **Licensing hygiene:**
  - Our code is MIT.
  - We may port Foundry pf2e logic (Apache-2.0, compatible) with attribution/NOTICE.
  - We must not copy WG source (GPL-3.0); ideas and data shapes only.
  - Content packs carry their own ORC/OGL notices, separate from the code license.

---

## Part 2: Survey of data-driven character-rules designs

### 2.1 PCGen LST (Java, LGPL-2.1; d20/PF1/3.5e, plus a partial **PF2e CRB (pre-Remaster)** dataset)

**Format and BONUS**
- Tab-separated "LST" lines of `TOKEN:value` per object. — [PCGen repo](https://github.com/PCGen/pcgen) **[Fact]**
- Bonus syntax is `BONUS:<category>|<group>|<formula>`, optionally followed by `|PRExxx` and `|TYPE=<type>`.
- Stacking:
  - typed bonuses take only the highest of each TYPE;
  - typeless bonuses always add;
  - `.STACK` and `.REPLACE` subtypes exist;
  - a `miscinfo.lst` declares which TYPEs always stack.
  - — PCGen docs `docs/listfilepages/globalfilestagpages/globalfilesbonus.html` (in repo) **[Fact]**

**PRE and CHOOSE**
- `PRExxx` tags can qualify a whole object or a single BONUS (appended with `|`). `!` negates; `PREMULT:n,[..],[..]` gives n-of-m / OR, and can be nested. — `globalfilesprexxx.html` **[Fact]**
- `CHOOSE:ABILITY|category|TYPE=…|PC|QUALIFIED…` plus `SELECT` gives the number of picks; `LIST`/`%LIST` substitutes the chosen value into later tokens. — `globalfileschoose.html` **[Fact]**

**Newer formula system and PF2e data**
- PCGen 6.x added `MODIFY:var|SET/ADD/MAX/MIN/MULTIPLY|value|PRIORITY=n` with plugin modifiers (Add, Divide, Max, Min, Multiply, Set). — `code/src/java/plugin/modifier/number/*` **[Fact]**
- PF2e data examples:
  - `Toughness … BONUS:HP|CURRENTMAX|TL`
  - `Canny Acumen … CHOOSE:ABILITYSELECTION|Internal|TYPE=CANNY ACUMEN … ABILITY:Internal|AUTOMATIC|%LIST`
  - Ancestries: `BONUS:HP|CURRENTMAX|10|TYPE=Ancestry`
  - `data/pathfinder_2e/core_rulebook/*` holds 50 files, mostly `BONUS` (≈2,500 BONUS tokens vs 28 MODIFY). — **[Measured]**
- **Good:**
  - Decades of coverage.
  - Typed stacking as data.
  - Prerequisites qualify individual effects, not just whole objects.
  - Extensible TYPE registry.
- **Bad:**
  - Cryptic positional mini-syntax full of magic group names.
  - Two overlapping formula systems (BONUS and the newer MODIFY), with PRIORITY numbers.
  - The CHOOSE "%LIST" indirection is hard to follow.
  - Silent failures are common (mailing lists are full of "invalid BONUS" errors).
  - PF2e data is pre-Remaster and incomplete, so not reusable here.

### 2.2 Aurora Builder (D&D 5e; XML "elements"; closed app, community content repos)

- Each `<element id type name source>` has `<requirements>` (boolean expression over element IDs and `[stat:value]`), `<description>`, `<sheet>` (display text with `{{stat}}` interpolation) and `<rules>`. — e.g. `core/players-handbook/feats.xml` in [AuroraLegacy/elements](https://github.com/AuroraLegacy/elements) **[Fact]**
- Rules are just three verbs:
  - `<grant type id level requirements/>` (2,200+ uses);
  - `<select type name supports number level requirements/>`, a choice whose options are elements whose `supports` matches;
  - `<stat name value bonus level equipped requirements alt inline/>`.
  - — **[Measured]** in the core folder.
- Stats are **free-form named numeric variables** that content can create, e.g. Tough: `stat tough:hp = level` ×2, then `stat hp += tough:hp`.
- The `bonus="…"` attribute groups contributions. From usage such as `ac:calculation … bonus="calculation"` or `darkvision:range … bonus="base"`, same-group values appear to take the highest rather than add (**[Inference]** from usage; no official doc found).
- `equipped="[armor:none]"` gives equipment-state predicates.
- **Good:**
  - A tiny vocabulary (grant/select/stat) covers most of 5e.
  - User-defined stats make homebrew mechanics possible without code.
  - `supports` tags let any pack add options to an existing choice, like WG's `injectSelectOption`.
- **Bad:**
  - Stringly-typed stat names with no registry: typos fail silently.
  - Stacking semantics are implicit.
  - Docs are thin (the wiki has no schema).
  - Old characters "may require re-selecting some options" after content updates (README), which shows choice persistence is fragile.

### 2.3 Fight Club 5e XML compendium (mobile app)

- Modifiers are free text: `<modifier category="bonus">weapon attacks +1</modifier>`. There are about 8k such lines, and the corpus uses inconsistent casing and synonyms (`ac` vs `Armor Class`, `melee attacks` vs `Melee Attacks`). — **[Measured]** in [FightClub5eXML](https://github.com/vidalvanbergen/FightClub5eXML) sources
- **Lesson:** free-text targets don't scale. We need a closed, validated target vocabulary.

### 2.4 Foundry VTT core Active Effects (all systems; used heavily by dnd5e)

- A change is `{key: data.path, mode, value, priority}`.
- Modes and default priorities: Custom 0, Multiply 10, Add 20, Subtract 20, Downgrade 30, Upgrade 40, Override 50. Changes from **all** effects are sorted together by priority.
- Applied to a prepared copy of the actor; values may use `@path` references.
- Item effects transfer to the owner ("Apply Effect to Actor"); systems may gate them on equipped/attuned.
- — [foundryvtt.com/article/active-effects](https://foundryvtt.com/article/active-effects/) **[Fact]**
- dnd5e examples (`system.bonuses.abilities.save` with mode Add). Formula values are not shown evaluated on the sheet. — [dnd5e AE guide (HackMD)](https://hackmd.io/@foundryvtt-dnd5e/active-effects) **[Fact]**
- dnd5e separately has an **Advancement** framework: HitPoints, ItemGrant, ScaleValue (1.6), ItemChoice (2.2), ASI (2.3). Choices are stored on the class item's advancement `value`. — [dnd5e release notes 1.6.0](https://newreleases.io/project/github/foundryvtt/dnd5e/release/release-1.6.0), [2.2.0](https://newreleases.io/project/github/foundryvtt/dnd5e/release/release-2.2.0) **[Fact]**
- **Good:**
  - Very simple and general.
  - The mode set (add / multiply / upgrade / downgrade / override) is a good minimal vocabulary for "set-like" changes.
  - Separating level-up choices (Advancement) from passive changes (AE) is a sound split.
- **Bad:**
  - Raw data paths couple content to internals.
  - No typed stacking.
  - No conditional (situational) modifiers without modules.
  - Ordering through numeric priorities.
  - Cannot cleanly target derived values.

### 2.5 Foundry pf2e Rule Elements (already in prior notes §1; new measurements here)

Counts over feats + classes packs at commit `b81a14a9`. — **[Measured]**

**Coverage**
- 6,515 documents; 2,576 (≈40%) have any `rules`.
- Remaster-tagged: 5,014, of which 1,941 (≈39%) have rules.
- So ~60% of feats are description-only (no automation needed, or not automatable).

**RE frequency**

| RE key | Uses |
|---|---|
| ItemAlteration | 999 |
| ActiveEffectLike | 807 |
| GrantItem | 657 |
| FlatModifier | 620 |
| RollOption | 582 |
| ChoiceSet | 306 |
| Note | 295 |
| AdjustDegreeOfSuccess | 140 |
| DamageDice | 137 |
| Resistance | 135 |
| BaseSpeed | 135 |
| Strike | 114 |
| MartialProficiency | 97 |
| AdjustModifier | 94 |
| CriticalSpecialization | 60 |
| DamageAlteration | 55 |
| AdjustStrike | 52 |
| Sense | 41 |
| ActorTraits | 41 |
| Aura | 25 |
| … long tail … | |

**What the top keys are actually used for**
- ItemAlteration is mostly:
  - `other-tags add` (498): internal tagging;
  - `description add` (264): text injection, like WG's `injectText`;
  - `traits add` (134).
- ActiveEffectLike is dominated by `system.skills.<x> upgrade` (≈313) and `system.proficiencies.attacks/defenses upgrade` (≈104), i.e. **rank upgrades**, plus many `flags.system.<archetype>DedicationCount add` counters (custom variables).
- FlatModifier:
  - types: circumstance 423, untyped 94, status 82, item 13;
  - selectors: arrays 121, `saving-throw` 100, `skill-check` 28, `ac` 28, `perception` 27, `hp` 21, `strike-damage` 21, `initiative` 16, `land-speed` 15.
  - Most modifiers are **situational circumstance bonuses** with predicates.
- RollOption: 540 of 582 are `toggleable`, i.e. stances, modes and "while X" toggles.

**Selector domains are hierarchical**
- A skill statistic is affected by `[slug, "<attr>-based", "skill-check", "<attr>-skill-check", "all"]` (+ `lore-skill-check`).
- A save by `[save, "<attr>-based", "saving-throw", "all"]`.
- AC by `["all", "<attr>-based"]`.
- — `src/module/actor/character/document.ts` L776, L842; `system/statistic/armor-class.ts` L22 **[Measured]**

Size: `predication.ts` is 253 lines and `actor/modifiers.ts` is 839, both small enough to port (Apache-2.0). — **[Measured]**

**Implications for our design [Inference]**
1. Support rank upgrades, typed situational modifiers, grants, choices, toggles, notes and counters first. Those cover the bulk.
2. Hierarchical selectors are a big ergonomic win.
3. The converter can map ≈80–90% of RE uses mechanically (FlatModifier, AE-like rank upgrades, GrantItem, ChoiceSet, RollOption, Note, BaseSpeed, Sense, Resistance/Weakness/Immunity, MartialProficiency). The rest keeps the raw RE as a "not automated" note.

### 2.6 Wanderer's Guide operations (prior notes §2)

- There are about 20 operation types over ~166 named typed variables.
- `select` answers live in `character.operation_data.selections` keyed by operation UUID; aliases were needed later.
- Conditionals are AND lists.
- `addBonusToValue` has PF2e typed stacking; with `value:null` it is a text "rider".
- **Good:** stable named variables; a flat replayable choice map.
- **Bad:**
  - Silent failure on unknown variables.
  - UUID-keyed selections orphan easily.
  - The engine has accumulated ~6.2k lines of special cases.
  - GPL-3.0.

### 2.7 D&D Beyond homebrew modifiers

- Modifier = **type** (Bonus, Set, Set Base, Proficiency, Expertise, Advantage, Damage, Resistance, Language, Sense…) + **subtype** (the target, e.g. "Strength Score", a skill) + fixed value / stat-based value + restrictions.
- Homebrew uses *the same modifiers that encode official content*: "there aren't modifiers for options that don't exist officially".
- Official documentation was promised "after a homebrew revamp" and never comprehensively delivered.
- Community spreadsheets reverse-engineer which combinations work.
- — [DDB forum: modifier details](https://www.dndbeyond.com/forums/homebrew-house-rules/138308-modifier-details/previous), [DDB magic-item homebrew post](https://www.dndbeyond.com/posts/1103-how-to-create-a-homebrew-magic-item-using-d-d) **[Fact, forum-grade]**
- **Good:**
  - Type × subtype is easy to present as two dropdowns, which is great for a form editor.
  - "Set" vs "Set Base" vs "Bonus" distinguishes overriding a final value from overriding a base.
- **Bad:**
  - The closed vocabulary is undocumented, and combinations silently do nothing.
  - No user-defined variables.
  - **Lesson:** a closed target set is right, but it must be documented and validated at authoring time.

### 2.8 Hero Lab (Lone Wolf; Classic authoring kit)

- Every "pick" (selected thing) runs *eval scripts* written in a proprietary scripting language. Each script has a **timing** (phase + numeric priority), plus optional `before`/`after` dependency names that the compiler checks.
- All scripts re-run on every change.
- Phase names seen in practice include PreLevel/PostLevel, Post-attributes, Final and Render.
- Users routinely debug "my value isn't ready yet" ordering bugs by moving scripts to later phases or priorities.
- — [Wolf Lair forum: evaluation timing confusion](https://forums.wolflair.com/threads/evaluation-timing-confusion.64890), [HL 5e colab wiki](https://github.com/Sklore/HL_DD_5e_Colab/wiki/4.-Common-Scripts) **[Fact, forum-grade]**
- **Good:**
  - Unlimited power.
  - Named before/after dependencies are better than raw numbers.
- **Bad:**
  - Turing-complete scripts make homebrew a programming job and validation impossible.
  - Ordering bugs are the #1 support topic.
- **Lesson:** keep authored content declarative and let the engine compute order from dependencies. Scripts stay a code-level escape hatch only.

### 2.9 Pathbuilder 2e custom packs

- Closed source, with no public schema (prior notes §3).
- The custom-pack JSON uses `listCustom*` arrays.
- It cannot be learned from beyond that.

### 2.10 Generic game-dev attribute pipelines

**Unreal GAS (Gameplay Ability System)**
- Attributes have `BaseValue` and `CurrentValue`.
- Modifiers have operations Add / Multiply / Divide / Override.
- Aggregation is `((CurrentValue + Additive) * Multiplicative) / Division`; Override wins (last applied).
- Magnitudes can be ScalableFloat, AttributeBased, a custom calculation class (code) or SetByCaller.
- Gameplay Effects have *Application* and *Ongoing tag requirements* and turn on and off as tags change.
- A configurable aggregator policy (`MostNegativeMod_AllPositiveMods`, used in Paragon) restricts which modifiers qualify. That is exactly PF2e's "worst penalty per type" pattern.
- — [tranek/GASDocumentation](https://github.com/tranek/GASDocumentation) README §4.4–4.5 **[Fact]**
- **Lesson:**
  - Separate base value from modifier aggregation.
  - Make the qualification/stacking policy pluggable per stat.
  - Let tags (our predicates) gate effects dynamically.
  - Allow code-backed magnitude calculations as an escape hatch.

**Unity CharacterStats (Kryzarel)**
- Modifier types Flat=100, PercentAdd=200, PercentMult=300, with an explicit order value per type.
- A modifier carries a `Source` so all modifiers from one item can be removed together.
- — [Medium part 2](https://medium.com/@kryzarel/character-stats-attributes-in-unity-pt-2-additive-modifiers-optimizations-1dfb2d42f3c8), [gist](https://gist.github.com/Kryzarel/87d555ce2e67ca9cffc9c5cb9c649fab) **[Fact]**
- **Lesson:** order by *operation class*, not per-item priority, and keep source provenance on every modifier (needed for breakdowns).

### 2.11 Incremental / reactive computation, rule engines, expression languages

- **Salsa** (rust-analyzer): pure "queries" from inputs, memoised, with dependency tracking to decide what to recompute. — [salsa README](https://docs.rs/crate/salsa/0.25.1/source/README.md) **[Fact]**
- **Spreadsheet-style pull evaluation** works the same way: each cell (stat) is a pure function of other cells, evaluated on demand with cycle detection. **[Inference]**
- **Signals** (Preact/alien-signals/TC39 proposal, still Stage 1 per reliable sources) give fine-grained reactivity in UIs. They are not needed in the engine: a whole-character recompute is cheap. **[Inference]**
- **Rule engines** (Drools, json-rules-engine) target forward-chaining business rules over facts. They are overkill here: PF2e needs *aggregation with stacking*, not general inference. **[Inference]**
- **JsonLogic** encodes rules as JSON (`{"and":[{">":[{"var":"x"},1]}]}`). It is portable and safe because it is interpreted data, but verbose to hand-write. — [json-logic-js](https://npmjs.com/package/json-logic-js) **[Fact]**
- **Filtrex** compiles a spreadsheet-like expression language to a JS function without `eval`, with developer-controlled functions and data and no loops or recursion. — [filtrex](https://github.com/m93a/filtrex/) **[Fact]**
- **CEL** (Common Expression Language) is a non-Turing-complete language designed for safe evaluation. JS implementations include `cel-js` (Chevrotain) and `@marcbachmann/cel-js` (zero-dependency). — [cel-js](https://github.com/cmars/cel-js), [@marcbachmann/cel-js](https://www.npmjs.com/package/@marcbachmann/cel-js) **[Fact]**
- **expr-eval** had critical CVEs in 2025 (see §1.2), so avoid it. **[Fact]**

### 2.12 Synthesis: what to copy [Inference]

| Idea | From |
|---|---|
| Typed modifiers with highest bonus / worst penalty per type, untyped penalties stacking, a breakdown with provenance | Foundry pf2e, PCGen TYPE, GAS aggregator policies |
| Closed, documented, validated target vocabulary with **hierarchical domains** (`all` → `skill-check` → `str-based` → `athletics`) | Foundry pf2e domains; *avoid* FC5e free text and DDB undocumented combos |
| User/pack-defined custom variables (counters, scaling values) | Aurora named stats, Foundry `flags.system.*Count`, WG `createValue` |
| String-set predicates with and/or/not/gte… | Foundry pf2e predicates (≈250 LOC to port) |
| Few verbs: grant / choose / modify | Aurora (grant/select/stat), dnd5e Advancement vs AE split |
| Extensible option lists ("supports"/inject): packs add options to existing choices | Aurora `supports`, WG `injectSelectOption` |
| Set-like modes: upgrade/downgrade/override/base | Foundry AE modes, DDB Set vs Set Base |
| Flat, replayable choice log, but with **stable semantic keys** | WG `selections` (minus UUID keys), dnd5e advancement values |
| No author-visible priorities: engine computes order from dependencies | Lesson from Hero Lab, Foundry, PCGen PRIORITY pain |
| Effects gated dynamically by state (toggles/conditions) | GAS ongoing tag requirements, Foundry toggleable RollOptions |
| Code escape hatch for the rare complex case | GAS custom calculation classes, Foundry RE subclasses |

---

## Part 3: Proposed effects framework

### 3.1 Content schema (summary)

**Pack manifest (`pack.yaml`)**
```yaml
id: hb.mycampaign            # namespace; official: pf2e.core, pf2e.legacy
name: "My Campaign Homebrew"
version: 1.2.0
license: "CC-BY-4.0 / private"
kind: homebrew               # official | homebrew
dependsOn: [pf2e.core]
```

**Entity base fields (all kinds)**
- `id`: `<pack>:<kind>/<slug>` (e.g. `hb.mycampaign:feat/iron-gut`).
- `kind`: one of ancestry, heritage, background, class, classFeature, subclass, feat, archetype, item, spell, condition, trait, language, deity, action, effect.
- `name`, `level`, `traits[]`, `rarity`, `source{pack,page}`, `description` (md).
- `prerequisites`: `{predicate?, text}`.
- `effects: Effect[]`.
- `patches`: only in homebrew packs, as JSON-merge/patch ops against another entity id (errata, house rules).
- `extends`: adds options to an existing choice (e.g. `{choice: "pf2e.core:class/fighter#weaponGroup", options:[…]}`).
- Kind-specific blocks: class (`hp`, `keyAttribute`, `featLevels`, `initialRanks`, `features[{level, ref}]`), ancestry (`hp`, `size`, `speed`, `boosts`, `flaws`, `languages`), item (`category`, `bulk`, `price`, `usage`, `weapon{…}`, `armor{…}`, `runes`), spell…

### 3.2 Target naming: a closed but extensible stat registry

Stat ids are hierarchical selector strings. A registry, in code, declares every stat and the **domains** it listens to. Modifiers target a stat id or any domain; validation rejects unknown targets.

| Target | Domains / notes |
|---|---|
| `attr:str` … `attr:cha` | attribute modifiers |
| `hp`, `hp:per-level` | |
| `ac` | domains `all`, `dex-based`, `ac` |
| `perception` | domains `all`, `check`, `wis-based`, `perception`; `perception-dc` |
| `save:fortitude` / `save:reflex` / `save:will` | domains `all`, `check`, `saving-throw`, `con-based`… |
| `skill:<slug>`, `lore:<slug>` | domains `all`, `check`, `skill-check`, `<attr>-based`, `<attr>-skill-check`, `lore-skill-check` |
| `class-dc:<class>`, `spell-attack:<entry>`, `spell-dc:<entry>` | |
| `strike-attack[:<item>\|:melee\|:ranged\|:unarmed]`, `strike-damage[...]` | |
| `speed:land` / `speed:swim` / `speed:climb` / `speed:fly` / `speed:burrow`, `speed:all` | |
| `initiative` | |
| `bulk:encumbered`, `bulk:max` | |
| `focus:max`, `hero:max`, `resource:<packId>:<name>` | |
| `var:<packId>:<name>` | pack-declared custom numeric/boolean variables (Aurora-style) |

**Proficiency targets** are a separate namespace:
- `prof:skill:<slug>`, `prof:lore:<slug>`
- `prof:save:<save>`, `prof:perception`
- `prof:attack:<category|group|weapon-id>`, `prof:defense:<category>`
- `prof:class-dc:<class>`, `prof:spell:<tradition>`

### 3.3 Effect kinds (22 declarative kinds + 1 escape hatch)

Every effect has `{kind, when?: Predicate, label?, slug?}`.

| # | kind | Purpose | Key fields |
|---|---|---|---|
| 1 | `modifier` | typed bonus/penalty | `target`, `value: Expr`, `type: circumstance\|status\|item\|untyped`, `when`, `slug` (dedupe) |
| 2 | `base` | set a base value (Set Base) | `target`, `value`, `mode: set\|max\|min` (e.g. base land speed, Dex cap, unarmored AC base) |
| 3 | `override` | final override (rare; e.g. battle-form AC) | `target`, `value`, `precedence` |
| 4 | `proficiency` | rank set/upgrade/increase | `target`, `rank: 0..4 \| Expr`, `mode: upgrade\|increase\|downgrade`; level caps enforced in code |
| 5 | `attribute` | boost/flaw slots | `boosts: [{options:[..]\|"free"}]`, `flaws` |
| 6 | `grant` | give an entity | `ref` \| `query`, `count?`, `preselect?{choiceId: value}` |
| 7 | `choice` | player selection, persisted in the choice log | `id`, `prompt`, `from: {options:[{value,label,effects[]}]} \| {query:{kind, predicate}} \| {stat:"prof:skill:*", filter}`, `count`, `allowDuplicate`, `effects` (applied with `{choice}` bound) |
| 8 | `featSlot` | add feat slots | `group: ancestry\|class\|skill\|general\|archetype\|custom`, `levels:[..]`, `filter: Predicate` (Natural Ambition, Free Archetype, homebrew bonus slots) |
| 9 | `toggle` | user-toggleable state that publishes facts | `id`, `label`, `default`, `facts:[..]` (stances, rage, "wielding two-handed") |
| 10 | `fact` | always-on fact for predicates | `facts:[..]` (Foundry static RollOption) |
| 11 | `trait` | add/remove character traits | `add[]`, `remove[]` |
| 12 | `sense` | | `type`, `acuity`, `range` |
| 13 | `speed` | movement type base | `type`, `value` (sugar for `base`) |
| 14 | `iwr` | immunity/weakness/resistance | `iwr`, `damageType`, `value: Expr`, `exceptions[]`, `when` |
| 15 | `language` | | `add[]` \| `choose:{count, from}` |
| 16 | `size` | | `value` |
| 17 | `strike` | natural/unarmed attack | `name`, `category`, `group`, `damage{dice, die, type}`, `traits[]` |
| 18 | `itemAlter` | alter a granted or owned item (weapon die step, traits, runes) | `selector: Predicate on item`, `property`, `mode`, `value` |
| 19 | `damage` | extra damage dice / flat damage on strikes | `target`, `dice`, `die`, `damageType`, `when`, `critOnly` |
| 20 | `spellcasting` | spellcasting entry & slots; spells granted into an entry | `entry`, `tradition`, `type: prepared\|spontaneous\|innate\|focus`, `attribute`, `slots: table ref \| inline`; `spell{entry, ref, rank}` |
| 21 | `resource` | trackable pool | `id`, `max: Expr`, `reset: daily\|refocus\|manual` (focus points, hero points, custom daily uses) |
| 22 | `note` / `textInject` | non-numeric riders shown on a stat, or text appended to another entity | `target`, `text`, `when` |
| 23 | `var` | declare/adjust pack-defined variables | `declare{name, type, default}` \| `{name, op: add\|max\|min\|set, value}` |
| 24 | `adjustModifier` | change other modifiers (e.g. "your circumstance bonus from X becomes +2", suppress) | `match{slug\|target\|type}`, `mode`, `value` |
| — | `hook` | **escape hatch**: call registered code | `hook: "<plugin>:<name>"`, `params:{}` |

**Notes on scope [Rec]**
- Ship 1–8, 9–10, 12–16, 21–23 first; that set covers ≈90% of measured Foundry usage.
- Add 17–20 and 24 with Strikes and spellcasting.
- Out of scope for now (prose notes only): degree-of-success adjustment, roll twice, auras.

### 3.4 Stacking rules (code, per stat)

The stacking policy is a per-stat pluggable function:
1. Collect the **active** modifiers for the stat: the stat's own id plus all of its domains. "Active" means `when` passes against the *static* fact set.
2. Apply `adjustModifier` effects.
3. **Dedupe by `slug`.** The same named effect from the same source doesn't stack; keep the strongest. This implements PF2e "duplicate effects".
4. For each type in {circumstance, status, item}, take the **highest bonus** and the **lowest (worst) penalty**, separately.
5. **Untyped penalties** all stack. Untyped bonuses stack too (RAW bonuses are always typed, so the validator *warns* on homebrew untyped bonuses).
6. `base` resolves first (set/max/min), then proficiency and attribute (chassis code), then the stacked modifiers, then caps/clamps (e.g. Dex cap applies to the attribute component of AC), then `override`.
7. Output: `{value, breakdown:[{label, source, type, value, applied:boolean, reason?}], situational:[…], notes:[…]}`.
8. ABP's potency bonuses are emitted as `item`-typed modifiers by the ABP module.

PF2e stacking references:
- [Paizo forum: Do all penalties stack?](https://paizo.com/threads/rzs43r7v)
- [Roll20 PF2 general rules](https://roll20.net/compendium/pf2/General%20Rules%20(Legacy))
- Foundry `applyStackingRules` (prior notes)
- Verify against Player Core text.

### 3.5 Predicates and facts

**Syntax.** Port Foundry's semantics: an array means AND; operators are `and/or/not/nor/nand/xor/if-then/iff`; comparisons are `eq/gt/gte/lt/lte` over `prefix:N` facts.

**Engine-generated facts (namespaces)**
- Self state:
  - `self:level:5`, `self:trait:dwarf`, `self:size:medium`
  - `class:fighter`, `ancestry:dwarf`, `heritage:<id>`
  - `feat:<id>`, `feature:<id>`, `has:<entityId>`
- Stats and ranks:
  - `rank:skill:athletics:2`, `attr:str:4`
- Equipment:
  - `armor:category:heavy`, `armor:none`, `shield:raised`
  - `wielding:<item-trait|group>`, `hands:free:1`
- Toggles and state:
  - `toggle:<id>`, `condition:frightened:2`, `condition:off-guard`
- Options and variants:
  - `variant:free-archetype`, `variant:abp`, `variant:pwol`
  - `choice:<ownerKey>#<choiceId>:<value>`
  - `var:<pack>:<name>:N`

**Static vs situational, decided automatically by namespace**
- Predicates that reference only *static* namespaces (self, class, feat, rank, attr, armor, toggle, condition, variant, choice, var) are evaluated at build time.
- A modifier whose predicate references *situational* namespaces is never summed. It is rendered as a conditional line on the sheet, e.g. "+1 circumstance vs. poison". Situational namespaces are:
  - `target:*` (e.g. `target:trait:undead`);
  - `action:*` (e.g. `action:shove`);
  - `vs:*` (e.g. `vs:emotion`, `vs:poison`);
  - `env:*`.
- An optional "situational preview" panel lets the user tick `vs:poison` to see the adjusted number.
- This removes the need for authors to flag situational modifiers by hand.

**Prerequisites** are predicates plus `text`. Unparseable or legacy prerequisites stay `text`-only and show as "unchecked".

### 3.6 Choices and the character choice log

**Shape**
- A character file = `{build, play, notes}`.
- `build.choices` is a flat map: **stable semantic key → value(s)**.
- Key = `<instancePath>#<choiceId>`, where `instancePath` is the grant chain from a build root.
  - Example: `slot:L1.ancestry>pf2e.core:feat/natural-ambition#feat`.
  - Example: `class>pf2e.core:class/fighter#skills`.
- Roots are fixed slots:
  - `ancestry`, `heritage`, `background`, `class`;
  - `slot:L<level>.<group>[.<n>]` for feat slots;
  - `boost:L<level>`, `skillInc:L<level>`;
  - `inventory:<itemInstanceId>`.

**Repair metadata.** Each value stores `{v, label, contentHash?}` so that removed or renamed content shows "needs re-selection: was 'X'". This avoids Aurora's and WG's orphaned-selection problem.

**Example**
```json
{
  "schemaVersion": 1,
  "id": "c_7f3a", "name": "Brakka Stonesong", "level": 5,
  "packs": ["pf2e.core@2026.12", "hb.mycampaign@1.2.0"],
  "variants": { "freeArchetype": false },
  "build": {
    "ancestry": "pf2e.core:ancestry/dwarf",
    "heritage": "hb.mycampaign:heritage/emberforge-dwarf",
    "background": "pf2e.core:background/blacksmith",
    "class": "pf2e.core:class/fighter",
    "boosts": { "ancestry": ["con","wis","str"], "background": ["str","con"], "class": "str",
                "L1": ["str","dex","con","wis"], "L5": ["str","dex","con","int"] },
    "feats": { "L1.ancestry": "pf2e.core:feat/dwarven-weapon-familiarity",
               "L1.class": "pf2e.core:feat/sudden-charge",
               "L2.class": "pf2e.core:feat/intimidating-strike",
               "L2.skill": "pf2e.core:feat/intimidating-glare",
               "L3.general": "hb.mycampaign:feat/iron-gut",
               "L4.class": "pf2e.core:feat/power-attack",
               "L4.skill": "pf2e.core:feat/quick-repair",
               "L5.ancestry": "pf2e.core:feat/mountains-stoutness" },
    "skillIncreases": { "L3": "athletics", "L5": "intimidation" },
    "choices": {
      "class>pf2e.core:class/fighter#skills": { "v": ["acrobatics","intimidation"] },
      "slot:L3.general>hb.mycampaign:feat/iron-gut#skill": { "v": "medicine", "label": "Medicine" }
    },
    "inventory": [
      { "iid": "i1", "ref": "pf2e.core:item/battle-axe", "runes": { "potency": 1, "striking": 1 }, "equipped": "held2" },
      { "iid": "i2", "ref": "hb.mycampaign:item/stormcallers-band", "invested": true, "worn": true }
    ]
  },
  "play": {
    "hp": { "current": 61, "temp": 0 }, "heroPoints": 1,
    "conditions": [{ "ref": "pf2e.core:condition/frightened", "value": 1 }],
    "toggles": { "hb.mycampaign:item/stormcallers-band#charged": true },
    "resources": { "focus": 1, "hb.mycampaign:stormcall-uses": 0 },
    "spellSlotsUsed": {}
  }
}
```

**Why the split.**
- `build` is deterministic input to `derive()`.
- `play` is session state. Conditions in `play` are entities with effects too (e.g. frightened N = `modifier {target:"all", type:"status", value:"-@condition.value"}`, excluding DC-less things per rules), so they automatically change the numbers on the sheet.

### 3.7 Evaluation order: two-stage, no author-visible priorities

**Stage A, structure (fixpoint).**
1. Start from build roots, enabled packs (with patches and extends applied) and variants.
2. Expand `grant`, `choice` (using the log), `featSlot`, `spellcasting`, `toggle`, `fact`, `proficiency` and `attribute` into an *active effect set*.
3. Compute facts. Ranks and attribute modifiers are needed here because PF2e has "if you're already trained in X, choose another skill".
4. Re-evaluate `when` on structural effects and repeat until the active set is stable, with a max of ~8 iterations.
5. If the set oscillates or a grant cycle exists, report an error naming the entities involved (WG has similar cycle limits).

Ranks within Stage A resolve as: max of upgrades, then increases in earned-level order with level caps (code).

**Stage B, numbers (lazy pull graph).**
- Each stat in the registry has a `compute(ctx)` function written in chassis code: rank → proficiency bonus (variant hook), attribute, `base`, stacking, caps, `override`.
- `ctx.get(statId)` memoises and records the dependency.
- An `Expr` referencing `@stat(...)` calls `ctx.get`. Re-entrance is a cycle, reported as `hp → var:x → hp`.
- No priorities and no phases exposed to authors. The only ordering is data dependency, which the engine discovers.
- Cost: whole recompute on every edit (expected ≪ 10 ms). Memoisation is per derive call; no incremental cache is needed initially. It can run in a Web Worker if the UI ever stutters.

**Output.** An immutable `Sheet` object (all stats with breakdowns, situational lists, feat slots and their legality, choices pending, validation issues). The UI renders only this.

### 3.8 Formulas / expressions (safe evaluator)

`Expr = number | string`, parsed with a hand-written Pratt parser (~300 LOC) into an AST, validated at pack-load time.

| Category | Allowed |
|---|---|
| Literals | numbers, booleans, strings |
| Operators | `+ - * /`, comparisons, `&& \|\| !`, `cond ? a : b` |
| Functions | `min`, `max`, `floor`, `ceil`, `clamp`, `abs` |
| Lookups | `level`, `@attr.str`, `@rank("skill:athletics")`, `@stat("hp")`, `@var("hb.x:counter")`, `@choice` (bound value inside a choice's effects), `@condition.value`, `@item.level` |
| Table | `table(level, {1:2, 5:3, 10:4})` for scaling values |

Rules:
- No property access on arbitrary objects, no user functions, no loops, no `eval`/`new Function`.
- The identifier whitelist is checked statically, so unknown names are load-time errors, not silent zeros.
- Alternative: adopt an existing non-Turing-complete evaluator (filtrex-style or CEL via `@marcbachmann/cel-js`). Avoid `expr-eval` (CVE-2025-12735).

### 3.9 Situational modifiers on the sheet

- Each stat shows its total plus a list of conditional lines: `+1 circumstance vs. poison (Iron Gut)`, `Resistance fire 2 (Emberforge Dwarf)`.
- Toggles (stances, "charged") appear as switches in Play mode and flip facts. Numbers update live.
- `note` riders attach text to a stat, like WG's `value:null` riders and Foundry's `Note`.

### 3.10 Validation

1. **Schema (zod):** shapes, enums and required fields. Error messages carry JSON paths. Published as JSON Schema for editor autocomplete.
2. **Semantic (pack loader):**
   - every `ref` resolves;
   - every `target` exists in the stat registry or is a declared `var`;
   - predicates and Exprs parse, and their identifiers are known;
   - choice ids are unique per entity;
   - patches apply cleanly;
   - no grant cycles;
   - untyped-bonus and other lint warnings.
3. **Build legality (engine):** prerequisites, slot filters, the dedication rule, the max +4 at level 1, unfilled choices.
4. **Tests:**
   - golden characters;
   - a per-entity "smoke derive" in CI for every official and homebrew entity (apply it to a test character, ensure no errors);
   - property tests for stacking.

### 3.11 Escape hatch: code-level plugins and variant rules

A TS plugin API, compiled into the app or loaded from the library folder later. It has no sandboxing promises, so it is personal-use only.

```ts
export interface EnginePlugin {
  id: string;
  stats?: StatDefinition[];                 // new stats/domains (e.g. "mythic-points")
  effectKinds?: EffectKindDefinition[];     // new declarative kinds with their own zod schema + apply()
  hooks?: {
    proficiencyBonus?(rank, level, ctx): number;     // PWoL replaces this
    afterStructure?(state, ctx): void;               // ABP strips runes, adds potency modifiers
    featSlots?(classData, level, ctx): FeatSlot[];   // Free Archetype, Dual Class, Ancestry Paragon
    stackingPolicy?(statId, mods, ctx): Mod[];       // house-rule stacking
  };
  hookEffects?: Record<string, (params, ctx) => EffectOutput>;  // targets of `{kind:"hook"}`
}
```

How the variant rules map onto this:
- **Free Archetype:** almost pure data (a `featSlot` effect gated by `variant:free-archetype`).
- **PWoL:** a `proficiencyBonus` hook plus DC tables.
- **ABP:** the `afterStructure` hook.
- **Gradual boosts:** an attribute-slot schedule override.

Content referencing an unknown hook validates with a *warning* and is inert, so the content stays portable.

### 3.12 Illustrative homebrew JSON

**Feat** (situational bonus, choice with "already trained" fallback, a numeric scaling, a counter):
```json
{
  "id": "hb.mycampaign:feat/iron-gut",
  "kind": "feat", "name": "Iron Gut", "level": 1,
  "traits": ["general", "homebrew"], "rarity": "common",
  "prerequisites": { "predicate": [{ "gte": ["attr:con", 1] }], "text": "Constitution +1" },
  "description": "You've eaten worse. You gain a +1 circumstance bonus to saves against poison and ingested afflictions, and become trained in Medicine or Survival. At 9th level, the bonus increases to +2.",
  "effects": [
    { "kind": "modifier", "target": "save:fortitude", "type": "circumstance",
      "value": "level >= 9 ? 2 : 1", "when": [{ "or": ["vs:poison", "vs:ingested"] }],
      "slug": "iron-gut", "label": "Iron Gut" },
    { "kind": "choice", "id": "skill", "prompt": "Become trained in",
      "from": { "options": [
        { "value": "medicine", "label": "Medicine", "when": [{ "lt": ["rank:skill:medicine", 1] }] },
        { "value": "survival", "label": "Survival", "when": [{ "lt": ["rank:skill:survival", 1] }] },
        { "value": "any", "label": "Another skill (already trained in both)",
          "when": [{ "gte": ["rank:skill:medicine", 1] }, { "gte": ["rank:skill:survival", 1] }],
          "effects": [{ "kind": "choice", "id": "fallback", "prompt": "Any untrained skill",
                        "from": { "stat": "prof:skill:*", "filter": [{ "lt": ["@rank", 1] }] },
                        "effects": [{ "kind": "proficiency", "target": "prof:skill:@choice", "rank": 1, "mode": "upgrade" }] }] }
      ] },
      "effects": [{ "kind": "proficiency", "target": "prof:skill:@choice", "rank": 1, "mode": "upgrade" }] },
    { "kind": "var", "name": "hb.mycampaign:gut-feats", "op": "add", "value": 1 }
  ]
}
```

**Item** (invested worn item: item bonus, scaling resistance, a toggle, a daily resource, a granted action):
```json
{
  "id": "hb.mycampaign:item/stormcallers-band",
  "kind": "item", "name": "Stormcaller's Band", "level": 6, "rarity": "uncommon",
  "traits": ["invested", "magical", "electricity"],
  "item": { "category": "worn", "usage": "worn-ring", "bulk": 0, "price": { "gp": 220 } },
  "description": "A copper ring that hums before storms...",
  "effects": [
    { "kind": "modifier", "target": "save:reflex", "type": "item", "value": 1,
      "when": ["item:invested"], "label": "Stormcaller's Band" },
    { "kind": "iwr", "iwr": "resistance", "damageType": "electricity",
      "value": "max(2, floor(level / 2))", "when": ["item:invested"] },
    { "kind": "toggle", "id": "charged", "label": "Charged (after taking electricity damage)",
      "facts": ["hb:stormband:charged"], "when": ["item:invested"] },
    { "kind": "damage", "target": "strike-damage", "dice": 1, "die": "d6", "damageType": "electricity",
      "when": ["hb:stormband:charged"], "label": "Charged" },
    { "kind": "resource", "id": "hb.mycampaign:stormcall-uses", "label": "Call the Storm", "max": 1, "reset": "daily",
      "when": ["item:invested"] },
    { "kind": "grant", "ref": "hb.mycampaign:action/call-the-storm", "when": ["item:invested"] }
  ]
}
```
Here `item:*` facts are scoped to the owning item instance by the engine.

**Heritage** (ancestry-restricted, HP tweak, resistance, sense, a feat slot, a language choice, a situational bonus):
```json
{
  "id": "hb.mycampaign:heritage/emberforge-dwarf",
  "kind": "heritage", "name": "Emberforge Dwarf",
  "ancestry": "pf2e.core:ancestry/dwarf", "traits": ["dwarf", "homebrew"], "rarity": "uncommon",
  "description": "Your clan has worked the deep forges for generations...",
  "effects": [
    { "kind": "iwr", "iwr": "resistance", "damageType": "fire", "value": "max(1, floor(level / 2))" },
    { "kind": "modifier", "target": "hp", "type": "untyped", "value": -2, "label": "Emberforge (lean frame)" },
    { "kind": "sense", "type": "tremorsense", "acuity": "imprecise", "range": 10, "when": [{ "gte": ["self:level", 5] }] },
    { "kind": "modifier", "target": "skill:crafting", "type": "circumstance", "value": 1,
      "when": ["action:craft", "target:trait:metal"], "label": "Forge-born" },
    { "kind": "language", "choose": { "count": 1, "from": ["pf2e.core:language/petran", "pf2e.core:language/pyric"] } },
    { "kind": "featSlot", "group": "ancestry", "levels": [1], "filter": [{ "or": ["feat:trait:dwarf", "feat:trait:fire"] }],
      "label": "Emberforge bonus ancestry feat" }
  ]
}
```
In the heritage, the `-2 untyped` HP modifier triggers a lint *info* message ("untyped modifier on hp"), not an error. A homebrew author may intend it.

### 3.13 Homebrew authoring UI [Rec]

- A form editor per entity kind. Effects are edited as a list of cards:
  - pick a `kind`;
  - pick a target from a searchable tree of the stat registry (domains shown hierarchically);
  - a predicate builder (fact picker + and/or/not groups);
  - an Expr field with live parse and preview.
- "Clone official entity → homebrew".
- Live preview: "apply to <character>" shows the stat diff with breakdowns.
- Raw YAML/JSON tab with CodeMirror 6 (+ JSON-schema completion) or Monaco (built-in JSON schema support but ~2–5 MB). Round-trips with the form editor.
- Generate forms from zod via AutoForm only for simple blocks. The effect editor and predicate builder are custom components.

---

## Open questions / gaps
- Tauri: real-world Linux behaviour on the user's machine is unknown. Prototype early: a hello-world with a Mantine table plus fs read/write on the target OS.
- AutoForm / zod-v4 compatibility is unverified.
- Aurora `bonus` grouping semantics are inferred from usage, not documented.
- Hero Lab phase names come from forum-grade sources.
- PF2e stacking: verify the untyped-bonus and duplicate-effect wording against Player Core / AoN (not fetched directly).
- Performance of shipping the full Foundry-derived catalogue client-side is not benchmarked. Expect tens of MB of JSON, so lazy-load per kind and pre-build search indexes.
