# Forkable / reusable open-source codebases for a free, homebrew-capable PF2e (Remaster) character builder

Method: shallow clones of each repo into /tmp/repos/* on 2026-12-17 (nothing was built or run), reading LICENSE/README/package.json/source files, plus `git fetch --shallow-since` to count commits. The `gh` API was blocked for these repos in this session, so star counts come from the GitHub web pages via WebFetch. Note: the user said Obsidian integration is NOT important, so it gets one line only (in the "Other builders" section).

## Wanderer's Guide (wanderers-guide/wanderers-guide, v2)

### Takeaway
Wanderer's Guide is truly open source (GPL-3.0). Its full content database (≈15k feats/abilities, 2.7k spells, 7.2k items, 104 content sources including Player Core 1/2 and GM Core) is checked into the repo as a Postgres dump. It has a documented, data-driven "operations" rules engine and first-class homebrew "content sources", and it is very actively maintained. It is the strongest fork candidate. The main cost is its heavy Supabase backend (Postgres + PostgREST + GoTrue + Kong + Deno edge functions), which you would need to self-host with Docker, or else replace with a local data layer.

### Cited Findings
- **License:** `LICENSE.txt` is the verbatim GNU GPL v3 (29 June 2007). That is a true OSI open-source copyleft license, not "source-available". GitHub's sidebar also shows GPL-3.0. — [repo](https://github.com/wanderers-guide/wanderers-guide), [LICENSE.txt](https://github.com/wanderers-guide/wanderers-guide/blob/main/LICENSE.txt)
- **Popularity:** 38 stars, 21 forks, 2,630 commits (GitHub page, fetched 2026-12-17). The legacy v1 app is a separate GPL-3.0 repo whose last commit was 2024-04-06. — [repo](https://github.com/wanderers-guide/wanderers-guide), [legacy repo](https://github.com/wanderers-guide/wanderers-guide-legacy)
- **README:** "An open-source character builder and digital toolbox for Pathfinder 2e and Starfinder 2e". It links docs for local development, self-hosting with Docker, and an API reference at docs.wanderersguide.app. — [README](https://github.com/wanderers-guide/wanderers-guide/blob/main/README.md), [docs: docker](https://docs.wanderersguide.app/docker), [docs: development](https://docs.wanderersguide.app/development)
- **Stack:**
  - The frontend is Vite + React 19 + Mantine v9 + TanStack Query + Jotai + Zod v4 + TipTap + mathjs + pdf-lib (`frontend/package.json` dependencies).
  - The backend is Supabase: `supabase/` has `config.toml`, `migrations/`, and ~40+ Deno edge functions named `create-*` and `find-*` for ability-block, ancestry, archetype, background, class, content-source, item, spell, trait, creature, and so on.
  - The root `package.json` runs API tests with `deno test`.
  - Source: [frontend/package.json](https://github.com/wanderers-guide/wanderers-guide/blob/main/frontend/package.json), [supabase/functions](https://github.com/wanderers-guide/wanderers-guide/tree/main/supabase/functions)
- **Self-hosting:**
  - `docker-compose.yml` plus `docs/docker.md`, which call it a "community-supported skeleton, not a production deployment. The codebase targets Supabase cloud".
  - Services: frontend (nginx), kong 2.8.1, supabase/gotrue (auth), postgrest v12, storage-api, postgres-meta, supabase/edge-runtime (functions), optional studio, and supabase/postgres:15.
  - Setup: copy `.env`, generate a JWT secret and the anon/service keys, run `docker compose up -d`, then `./data/create-db-docker.sh` to load the schema and the "sanitized content dump".
  - Local development also needs Node 22+, Docker, the Supabase CLI, and psql (`docs/development.mdx`).
  - Source: [docs/docker.md](https://github.com/wanderers-guide/wanderers-guide/blob/main/docs/docker.md), [docker-compose.yml](https://github.com/wanderers-guide/wanderers-guide/blob/main/docker-compose.yml)
- **Content database is in the repo:** `data/data.sql` (57.6 MB) and `data/schema.sql` (100 KB). Row counts I measured by counting `COPY` blocks:

  | Table | Rows |
  |---|---|
  | content_source | 104 |
  | ability_block (feats, actions, class features, heritages…) | 14,942 |
  | trait | 1,278 |
  | ancestry | 118 |
  | archetype | 310 |
  | background | 656 |
  | class | 59 (PF2e + SF2e) |
  | class_archetype | 18 |
  | creature | 1,591 |
  | item | 7,182 |
  | language | 166 |
  | spell | 2,735 |
  | versatile_heritage | 31 |

  User tables (`character`, `campaign`, `public_user`) are empty. — [data/](https://github.com/wanderers-guide/wanderers-guide/tree/main/data)
- **Remaster and recent coverage:** `content_source` rows include Player Core (id 1), Player Core 2, GM Core, NPC Core, Monster Core 2, Divine Mysteries, War of Immortals, Tian Xia World Guide, Shining Kingdoms, Impossible Magic (2026-06), Feybound (2026-11), and Revenge of the Runelords. They also include many legacy books tagged "(backport)", some marked "(in progress)" (e.g. "Advanced Player's Guide (in progress)", "Secrets of Magic (in progress)"), plus Starfinder 2e sources (Starfinder Player Core, Tech Core, Galactic Ancestries) and a shared "Common Core". — `data/data.sql` COPY public.content_source block
- **Content model:** `docs/guides/content-data.mdx` says "WG content lives in Postgres, with one table per primary content type". `ability_block` holds "Feats, actions, class features, heritages, senses, physical features, modes"; `content_source` is the "book" a row belongs to. "Sources are owned (`user_id`) by the user who created them, or `null` for official Paizo sources." A frontend cache mirrors the tables in the browser. — [docs/guides/content-data.mdx](https://github.com/wanderers-guide/wanderers-guide/blob/main/docs/guides/content-data.mdx)
- **Homebrew:**
  - The `content_source` schema has `user_id`, `require_key`, `is_published`, `keys jsonb`, `required_content_sources bigint[]`, and `operations json[]`.
  - The frontend has `modals/CreateContentSourceModal.tsx` and `drawers/types/ContentSourceDrawer.tsx`; `process/homebrew/import/pathbuilder-custom-packs.ts` imports Pathbuilder custom packs.
  - The API exposes `create-content-source` and `create-<type>` endpoints.
  - Source: `data/schema.sql`, `frontend/src/modals/CreateContentSourceModal.tsx`
- **"Operations" rules engine:**
  - Every content row has an `operations json[]` column. Each operation is `{id, type, data}`.
  - The types, from `frontend/src/schemas/operations.ts` (`OperationTypeSchema`, a Zod enum), are: adjValue, addBonusToValue, setValue, createValue, bindValue, giveAbilityBlock, removeAbilityBlock, giveLanguage, removeLanguage, conditional, select, giveSpell, removeSpell, giveItem, giveTrait, giveSpellSlot, injectSelectOption, injectText, sendNotification, defineCastingSource.
  - The operations act on a variable store of "~166" named variables with types num / str / bool / prof / attr / list-str (e.g. `SKILL_ATHLETICS` prof, `ATTRIBUTE_STR` attr, `RESISTANCES` list-str).
  - `addBonusToValue` implements typed item/status/circumstance bonus stacking.
  - Conditionals use operators INCLUDES, EQUALS, LESS_THAN, etc.
  - The engine enforces limits of 64 nesting levels and 100,000 operations, and runs in a Web Worker (`process/operations/operations.worker.ts`, `operation-runner.ts`; ≈8.5k lines in `process/operations` + `process/variables`).
  - Source: [docs/guides/operations.mdx](https://github.com/wanderers-guide/wanderers-guide/blob/main/docs/guides/operations.mdx), [frontend/src/schemas/operations.ts](https://github.com/wanderers-guide/wanderers-guide/blob/main/frontend/src/schemas/operations.ts)
- **Interop:** `frontend/src/process/import/` has `pathbuilder`, `ftc` (Foundry), `guidechar` (legacy), `json`, and `legacy`. The Pathbuilder importer fetches `https://pathbuilder2e.com/json.php?id=<id>`. `process/export/` has export-to-json and export-to-pdf. `content_source.foundry_id` maps sources to Foundry compendium names. — `frontend/src/process/import/pathbuilder/import-from-pathbuilder.ts`
- **Activity:**
  - 1,280 commits from 2025-01-01 to 2026-12-16.
  - Monthly: 2025-12: 137, 2026-01: 92, 2026-07: 95, 2026-08: 75, 2026-09: 107, 2026-10: 213, 2026-11: 30.
  - Last commit 2026-12-16 ("Update Schema").
  - Main authors: "Quzzar" 885 and "Aaron Cassar" 387, with a few minor contributors.
  - Source: git log of the shallow clone
- **API docs:** OpenAPI docs exist at `docs/api-reference/openapi.json` (characters, content, campaigns, search, gm, integrations). — [docs/api-reference](https://github.com/wanderers-guide/wanderers-guide/tree/main/docs/api-reference)
- **Other features:** the repo also contains AI features (`frontend/src/ai/open-ai-handler.ts`, `ai/vector-db`), Patreon-linking tests and migrations, and dddice integration. — `frontend/src/ai/`, root `package.json` scripts
- **Fork:** `a-hodges/wanderers-guide-remaster` is also GPL-3.0 with an identical top-level layout; last commit 2026-10-28. — [repo](https://github.com/a-hodges/wanderers-guide-remaster)

### Inferences
- Wanderer's Guide is the only candidate that has all of the following at once:
  - a remaster-complete, structured content database inside the repo,
  - a declarative, homebrew-authorable mechanics language,
  - a homebrew authoring UI,
  - an OSI license.
- For a personal, standalone app, the realistic options are:
  - (a) self-host the full Docker Supabase stack (9 containers; the docs call it a skeleton), or
  - (b) fork the frontend and swap `request/request-manager.ts` (`makeRequest`) and the Supabase calls for a local store (SQLite/IndexedDB, loaded from `data.sql` converted to JSON), keeping the operations engine and UI.
  - Option (b) is a substantial but bounded refactor, because the engine already runs client-side in a Web Worker on cached content.
- GPL-3.0 means any distributed fork must stay GPL. For a personal app this is irrelevant.
- The codebase is large and highly specialised: many Starfinder and edge-case scripts, plus AI/Patreon features you would strip out. Its two maintainers commit heavily, so tracking upstream will mean frequent merge conflicts.
- Content legality: the dump contains Paizo rules text. The project presumably relies on ORC/OGL plus the Community Use Policy (not verified; see Gaps).

### Gaps
- I did not find a statement inside the repo about the license of the content data (ORC/OGL attribution) as opposed to the code.
- I did not verify whether there is a documented way to export or import a homebrew content source as a portable file (bundle). I only saw Pathbuilder custom-pack import and API create endpoints.
- I did not build or run the app, so it is unverified whether the Docker self-host works end to end.

## Foundry VTT pf2e system (foundryvtt/pf2e)

### Takeaway
The code is Apache-2.0 and the data packs are thousands of per-entry JSON files, all tagged with `publication.license` ("ORC") and `remaster: true/false`. This is the best-maintained machine-readable PF2e dataset, with mechanics encoded as Rule Elements. The rules engine, however, is tightly coupled to the Foundry runtime: `RuleElement` extends `foundry.abstract.DataModel` and uses `foundry.data.fields`. Its *data* is easy to reuse, but its *engine* is not practical to extract wholesale.

### Cited Findings
- **License:**
  - The README says: "All HTML, CSS and Javascript in this project is licensed under the Apache License v2". "Game system information and mechanics are licensed under the Open Game License (OPEN GAME LICENSE Version 1.0a)". Paizo content is "used with permission granted by the license agreement between Paizo. Inc and Foundry Gaming LLC".
  - The system "is licensed under the Limited License Agreement for module development 09/02/2020".
  - The README also notes that "much of what this system includes is covered under Paizo's Community Use Policy".
  - `LICENSE` is the Apache 2.0 text.
  - Source: [README](https://github.com/foundryvtt/pf2e/blob/master/README.md)
- **Per-item data license:** sample feats `packs/pf2e/feats/general/level-1/fleet.json` and `canny-acumen.json` have `system.publication = {license: "ORC", remaster: true, title: "Pathfinder Player Core"}`. — [packs](https://github.com/foundryvtt/pf2e/tree/master/packs)
- **Popularity:** 660 stars, 524 forks, 33,576 commits (GitHub page). — [repo](https://github.com/foundryvtt/pf2e)
- **Activity:** 1,055 commits between 2026-06-01 and 2026-12-16. `package.json` version 8.7.2. Last commit 2026-12-16 ("Add placeable template to Smoke Bomb's Note (#23882)"). — git log
- **Size:**
  - 43,454 tracked files, of which 36,243 are under `packs/`.
  - About 6,487 files under `packs/pf2e/feats/`, 2,035 under `packs/pf2e/spells*`, and 6,003 under `packs/pf2e/equipment/`.
  - `packs/pf2e/` holds folders per compendium (ancestries, heritages, backgrounds, classes, class-features, feats, spells, equipment, deities, conditions, feat-effects, many bestiaries…).
  - `src/` has 1,078 files (849 .ts, 64 .svelte).
  - The repo also has `system.sf2e.json` / `module.sf2e-anachronism.json` (Starfinder 2e).
  - Source: `git ls-tree` of HEAD
- **Pack format:** packs are stored as one JSON source file per document, built into Foundry LevelDB with `build:packs` (`tsx ./build/build-packs.ts`) and extracted with `extractPacks`. — `package.json` scripts
- **Rule Elements are data:**
  - Fleet is `[{"key":"FlatModifier","selector":"land-speed","value":5}]`.
  - Canny Acumen uses a `ChoiceSet` (with flag) plus `ActiveEffectLike` (mode `upgrade`, path `{item|flags.system.rulesSelections.cannyAcumen}`, value `ternary(gte(@actor.level,17),3,2)`).
  - Rule element source files live under `src/module/rules/rule-element/`: ae-like, choice-set, flat-modifier, grant-item, battle-form, damage-dice, adjust-modifier, crit-spec, etc.
  - Source: feat JSONs above; [src/module/rules](https://github.com/foundryvtt/pf2e/tree/master/src/module/rules)
- **Coupling to Foundry:**
  - `src/module/rules/rule-element/base.ts` imports `@actor`, `@item`, `@scene`, `@client/dice/roll.d.mts`, `@common/data/fields.d.mts`, and declares `abstract class RuleElement ... extends foundry.abstract.DataModel`, using `foundry.data.fields.*` and `foundry.data.validation.DataModelValidationError`.
  - `src/module/actor/modifiers.ts` imports ActorPF2e/ItemPF2e types and rule helpers.
  - By contrast, `src/module/system/predication.ts` imports only `remeda`, so the predicate logic is self-contained.
  - The unit tests (vitest) run without Foundry only by importing `build/lib/foundry-utils.ts` and mocking `global.game`, `MockActor`, `MockItem`, `MockToken` (`tests/setup.ts`, `tests/mocks/`).
  - Source: [base.ts](https://github.com/foundryvtt/pf2e/blob/master/src/module/rules/rule-element/base.ts), [tests/setup.ts](https://github.com/foundryvtt/pf2e/blob/master/tests/setup.ts)
- **Projects that reuse pf2e data outside Foundry:**
  - Hearthbook says its "game data in `data/` is extracted from the Foundry VTT Pathfinder 2e system … under the ORC License". — [Hearthbook](https://github.com/Hrovatic/Hearthbook)
  - pf2e-mcp (Apache-2.0, Python) builds a local SQLite database from the official rules data at install time and ships no game data itself (NOTICE.md). Per the WebSearch summary, it downloads that data from the foundryvtt/pf2e release. — [pf2e-mcp](https://github.com/rjenks/pf2e-mcp)
  - I found no project that runs the pf2e Rule Element engine itself outside Foundry. Hearthbook, pf2e-mcp, and Heroes Heaven each reimplement the calculations.

### Inferences
- Use Foundry pf2e as a **data source**: a JSON packs mirror with `remaster` flags, ORC tags, and Rule Elements. A custom engine could interpret a subset of Rule Elements: FlatModifier, ActiveEffectLike, ChoiceSet, GrantItem, plus predicates (portable, remeda-only).
- Porting the actual engine would mean shimming `foundry.abstract.DataModel`, the field classes, and Actor/Item documents. The repo's own test mocks show this is possible for narrow slices, but it would be a large, fragile effort that breaks with each Foundry version.
- Rule Element semantics are much richer and more battle-tested than WG operations: they cover combat, effects, and damage. But they are geared toward a VTT, not a step-by-step builder; for example, ChoiceSet stores selections as item flags.
- Using the code (Apache-2.0) is permissive. Using the content falls under ORC/OGL with Paizo permission tied to Foundry; whether a third party may redistribute the packs outside Foundry is unclear (see Gaps). Projects like Hearthbook and pf2e-mcp do so citing ORC, and pf2e-mcp deliberately downloads the data on the user's machine instead of redistributing it.

### Gaps
- I did not determine whether the Foundry "Limited License Agreement for module development" restricts reuse of the system's own code or data outside Foundry. The README only says the system is licensed under it.
- I did not measure what fraction of feats have machine-readable rules versus description-only entries.

## Pf2eTools (Pf2eToolsOrg/Pf2eTools)

### Takeaway
Pf2eTools is MIT licensed, with clean, renderer-oriented JSON data. It is effectively discontinued for new remaster content: it was declared in "Stagnation" in 2023, gets only sporadic community updates through 2025, and receives near-zero commits in 2026. It has no mechanics or rules engine. It is good only as a reference or text source for some books; it is not a builder base.

### Cited Findings
- **License:** `LICENSE.md` is MIT ("Copyright (c) 2017 TheGiddyLimit and contributors"). Stats: 142 stars, 70 forks, not archived. — [repo](https://github.com/Pf2eToolsOrg/Pf2eTools)
- **Maintenance status:** changelog v0.8.5 "Stagnation" (2023-08-04): "This update likely marks the end of Pf2eTools in its current version, as the new remastered rules and development kludge combine to make the book broadly unconvertable in any satisfying way. Minor fixes might still be pushed… but no new content or features are planned by 'the team'." — `data/changelog.json`
- **Later updates:** v0.10.0 (2025-09-28) "Catching up on the book releases" (Claws of the Tyrant, Shining Kingdoms, Myth-Speaker Player's Guide…), v0.10.1 (2025-09-28), v0.10.2 (2026-01-31, "Typos/tags"). — `data/changelog.json`
- **Commits:** 2025-03: 56, 2025-05: 35, 2025-06: 45, 2025-09: 23; 2026 total: 8 (01: 1, 02: 5, 06: 1, 10: 1). Last commit 2026-10-25. — git log
- **Data:** `data/` is 33 MB, with files per type (`feats/feats-<source>.json`, `spells/`, `items/`, `class/`, `ancestries/`, `bestiary/`, …). It uses `{@tag ...}` inline-reference markup and "Only 'official' (that is, published by Paizo) data". There is a 'remaster' filter for spells, rituals, and backgrounds. — [README](https://github.com/Pf2eToolsOrg/Pf2eTools/blob/master/README.md)
- **Remaster coverage:** `data/feats/feats-pc1.json` (868 `PC1` source tags) and `feats-pc2.json` (only 58 `PC2` tags) exist. — data/feats
- **Homebrew repo:** Pf2eToolsOrg/homebrew is MIT, with folders ancestry/, book/, collection/, feat/, heritage/…; last commit 2023-05-05. — [homebrew repo](https://github.com/Pf2eToolsOrg/homebrew)

### Inferences
- The low PC2 tag count suggests Player Core 2 is only partly covered (inference; not verified against the book).
- Pf2eTools has no rules encoding, so you would have to write all the mechanics yourself. It is not recommended as a base.
- Its homebrew JSON format (same schema as the core data) is a reasonable design reference for a "content as JSON files" approach.

### Gaps
- I did not measure exact remaster coverage per book (GM Core, Monster Core, PC2).

## Other GitHub PF2e character builders / sheets, and interop tooling

### Takeaway
A wave of new remaster builders (2026) exists, but most are either unlicensed (all rights reserved, so legally not forkable) or AI-oriented. The notable ones are listed below.

**Builders:**
- **Hearthbook:** an offline single-file PWA using data from Foundry; no license.
- **Heroes Heaven:** a Tauri Windows/Android app with homebrew and WG/Pathbuilder import; no license.
- **pf2e-mcp:** Apache-2.0; a Python rules DB, derived stats, and Pathbuilder JSON export.
- **Pathfinder 2e Character Forge:** Apache-2.0; AI/RAG-heavy.

**Interop:** the Pathbuilder JSON endpoint (`pathbuilder2e.com/json.php?id=`) is consumed by Wanderer's Guide and by Pathmuncher (MIT).

**Obsidian (one line, per the user's update):** existing plugins are minor (Fantasy Statblocks has PF2e creature layouts; PF2E Utils, GPL-3.0, only does inline checks). None is a character builder, and Obsidian integration is deprioritized.

### Cited Findings
- **Hrovatic/Hearthbook:**
  - "A personal Pathfinder 2e (Remaster) character builder that runs entirely in the browser. No account, no server". Static site: `index.html` (≈219 KB, the whole app) plus `data/*.json` (rules, feats, spells, equipment, creatures, companions).
  - Features: PWA/offline, PDF export, level-up wizard, play tab.
  - Data is extracted from Foundry pf2e under ORC.
  - "No license has been chosen for it yet, so by default all rights are reserved". Last commit 2026-12-03.
  - Source: [Hearthbook](https://github.com/Hrovatic/Hearthbook)
- **guybirinbom-hub/Heroes-Heaven:**
  - "fully-offline Pathfinder Second Edition (Remaster) character builder and digital character sheet for Windows and Android", using Tauri + React with an optional `@supabase/supabase-js` cloud sync.
  - It claims "All 27 Remaster classes", GMG variant rules (ABP, Free Archetype, Dual Class…), and "Author your own items, feats, spells, ancestries, heritages, backgrounds, and actions". It imports Wanderer's Guide, Pathbuilder, and FTC/Foundry formats (`FEATURES.md`).
  - There is no LICENSE file; the README states only that the content is used under ORC.
  - Git history is a single squashed commit (2026-11-18). Its `MIGRATION.md` says "No value that ever originated in Foundry".
  - Source: [Heroes-Heaven](https://github.com/guybirinbom-hub/Heroes-Heaven)
- **rjenks/pf2e-mcp:**
  - Apache-2.0, Python (uv/PyPI `pf2e-mcp`). An "MCP server for building Pathfinder 2nd Edition Remastered characters together with an AI assistant" over a local SQLite DB.
  - Tools: find feats a character qualifies for, validate a build, compute derived stats, level-up, "export to Pathbuilder JSON".
  - Ships no game data; it is built at install time. Last commit 2026-12-10.
  - Source: [pf2e-mcp](https://github.com/rjenks/pf2e-mcp), NOTICE.md
- **ASchaeffer15/pathfinder_character_creator ("Pathfinder 2e Character Forge & AI Studio"):**
  - Apache-2.0. A Pathbuilder-like UI with a LangChain/Hugging Face local AI and RAG.
  - Repo includes Dockerfile, `aon_scraper/`, `backend/`, `frontend/`, and `train_lora.py`. Last commit 2026-09-27.
  - Source: [repo](https://github.com/ASchaeffer15/pathfinder_character_creator)
- **Muircat/waymark:** a level-1-only guided builder with optional Supabase sync (per the search summary; the clone failed, so this is unverified). **KalMegati/pathfinder-2e-builder:** a CLI builder (MIT, per search). — [waymark](https://github.com/Muircat/waymark), [KalMegati](https://github.com/KalMegati/pathfinder-2e-builder)
- **MrPrimate/pathmuncher:** MIT ("Copyright (c) 2023 Jack Holloway"). A Foundry module that imports Pathbuilder characters into the Foundry pf2e system via `https://pathbuilder2e.com/json.php?id=...`. Last commit 2026-12-09. — [pathmuncher](https://github.com/MrPrimate/pathmuncher), [Foundry package](https://foundryvtt.com/packages/pathmuncher)
- **Other Pathbuilder importers:**
  - Fantasy Grounds: joshleblanc/fg_pathbuilder_import (per the forum archive).
  - The older Foundry "pathbuilder2e-import" package is listed as abandoned.
  - No public Pathbuilder JSON schema document was found.
  - Source: [FG forum](https://www.fantasygrounds.com/forums/archive/index.php/t-77652.html), [foundryvtt-hub](https://www.foundryvtt-hub.com/package/pathbuilder2e-import/)
- **Obsidian (minimal):**
  - javalent/fantasy-statblocks (MIT; last commit 2026-01-21) ships `src/layouts/pathfinder 2e/` creature layouts.
  - mprojectscode/obsidian-pf2e-utils-plugin (GPL-3.0, v0.0.4) does inline checks only.
  - Source: [fantasy-statblocks](https://github.com/javalent/fantasy-statblocks), [pf2e-utils](https://github.com/mprojectscode/obsidian-pf2e-utils-plugin)

### Inferences
- Hearthbook and Heroes Heaven show that a fully local, offline remaster builder with automation is feasible for a small team. But neither has a license, so you cannot fork them legally; they are useful only as UX references.
- Heroes Heaven's import support suggests WG's JSON export and the Pathbuilder JSON format are the de-facto interchange formats.
- Recommended ranking for a fork/base:
  1. Wanderer's Guide frontend + operations engine + bundled content dump (GPL-3.0), with the Supabase layer replaced by a local store, or self-hosted with Docker.
  2. A custom app using Foundry pf2e packs as data (Apache/ORC) and a purpose-built engine interpreting a subset of Rule Elements.
  3. Pf2eTools, for reference only.

### Gaps
- I did not get star counts for the smaller repos (`gh` API blocked; not fetched).
- I did not verify the Pathbuilder JSON schema beyond the import endpoints used by WG and Pathmuncher.
- I did not exhaustively search GitHub topics (e.g. "pf2e" topic listing), so smaller or older builders may be missing.
