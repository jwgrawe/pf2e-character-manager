# Wanderer's Guide (WG): fork assessment

Repo: github.com/wanderers-guide/wanderers-guide (GPL-3.0). I read the clone at `/tmp/repos/wg`, HEAD `84abdf14` (2026-12-16). The clone is shallow, holding 1,280 commits from 2025-01-02 onward.
Method: I read the code and ran static counts (wc, grep, git log, and an import-closure script at `/tmp/wgnotes/closure.py`). I executed nothing from the repo.

---

## 0. Headline findings

1. **The backend is thin.** All ~59 Supabase edge functions together are 6.8k LOC of Deno; about half is Patreon, rate-limit and auth plumbing.
   - The content `find-*` and `create-*` functions are 20–60-line CRUD wrappers around two shared helpers: `fetchData` and `upsertData` in `_shared/helpers.ts`.
   - Business logic in the backend is minimal. Rules logic lives in the frontend.
2. **There is one network choke point.** Every backend call goes through `makeRequest(type, body)` in `frontend/src/request/request-manager.ts` (39 caller files, 53 request types). The only exceptions are a handful of direct `supabase.auth.*` calls in 7 files.
   - Content reads all pass through `fetchContent()` in `process/content/content-store.ts`, which already mirrors data into IndexedDB.
   - So a local backend can be added as a shim *under* `makeRequest`, leaving the ~40 callers untouched.
3. **The rules engine is already headless.**
   - It runs in a Web Worker (`process/operations/operations.worker.ts`).
   - The repo's own test harness (`frontend/scripts/operation-test-harness.mjs`) bundles the real engine with esbuild into Node. It stubs only `@content/content-store` (about 15 functions reading rows from `data/data.sql`) and `@utils/notifications`.
   - Entry API: `_executeCharacterOperations({ character, content, context })`.
4. **Homebrew on hosted WG costs money; on a self-host or fork it is free.**
   - `create-content-source` checks `hasPatreonAccess(user, 2)` on the server, which means Wanderer tier. The frontend hides the "My Creations" tab behind the same check.
   - In a self-hosted instance, one SQL statement removes the gate, because the check returns true for any user with `is_developer` or `is_community_paragon`: `UPDATE public_user SET is_developer = true`.
   - Free users on hosted WG *can* add per-character "Custom Operations" (mechanics only, no named feats or items). They can also subscribe to other people's published homebrew.
5. **GPL-3.0 applies to any fork and to any extracted engine.**
   - Options (a) and (b) both produce GPL code if distributed. Only a clean-room engine (c) can be MIT.
   - WG's structured content (`data/data.sql`, including the `operations` JSON encodings) ships inside a GPL repo with no separate data license. The rules text underneath is Paizo ORC/OGL material.
   - Reusing WG's operation encodings in an MIT app is legally ambiguous. Treat it as GPL unless you get a lawyer's view or the WG authors' permission.

---

## 1. Architecture map

### Frontend: `frontend/src` (390 files, 105.8k LOC of TS/TSX)
Stack: React 19, Vite 6, strict TypeScript, Mantine 9, React Router 6, Jotai, TanStack Query 5, Zod 4, TipTap, mathjs, pdf-lib. It is already a PWA (vite-plugin-pwa, offline sheet caching).

| Area | LOC | Files | Contents |
|---|---|---|---|
| `pages/` | 25.4k | 69 | character_sheet 11.0k, campaign 4.2k, character_builder 3.9k, admin_panel 1.0k, homebrew 0.7k, plus Account, Login, Characters, Encounters, ContentUpdate, ContentCleaning, OAuth, Patreon, GmShare, StatBlock pages |
| `process/` | 23.6k | 75 | engine (operations 5.9k, variables 2.3k), content store 1.7k, items 1.5k, spells 0.7k, conditions 0.7k, import (pathbuilder, ftc/foundry, legacy, json), export (pdf v1/v2, json v4), upload (Foundry JSON → WG converter, 2.5k), homebrew (Pathbuilder custom-pack import) |
| `common/` | 17.3k | 76 | operation editor UI 4.5k, SelectContent 4.1k, dice 2.6k (dddice 3D dice service), rich text 1.2k |
| `modals/` | 12.5k | 37 | Create* homebrew editors (~6.5k), encounter/campaign modals |
| `drawers/` | 11.8k | 37 | content detail drawers and stat drawers |
| `utils/` | 4.9k | 44 | `use-character.tsx` (1.0k, load/save/sync), `character-save-buffer.ts` |
| `ai/` | 4.1k | 11 | OpenAI handler, vector DB, content cleaning |
| `schemas/` | 2.9k | 7 | Zod: content.ts 1.4k, operations.ts 0.8k, variables, requests |
| `request/`, `auth/`, `atoms/` | 0.7k | 11 | makeRequest, session reader, user manager, Jotai atoms |

**Routes** (`main.tsx`):
- `/characters`, `/builder/:id`, `/sheet/:id`, `/homebrew`
- `/campaigns`, `/campaign/:id`, `/encounters`, `/account`, `/admin`, `/auth/patreon/redirect`, `/gm-share/:id`, `/oauth/access`
- `/content-update/:id`, `/content-update-overview`, `/content-cleaning/*`, `/profile/characters/:id`, `/login`, `/update-password`, `/stat-block/:type/:id`

**State:**
- Jotai atoms (`atoms/`) hold UI and session state.
- TanStack Query handles fetching and caching characters and content lists.
- The engine keeps its state in module-level singletons: `variableMap` in variable-manager, and `contentStore`/`idStore` in content-store.

**Supabase coupling:**
- **Auth:** `supabase.auth.*` in 7 files: App.tsx, Layout.tsx, LoginPage, UpdatePasswordPage, AccountPage, session-reader.ts, request-manager.ts.
- **Edge functions:** everything else goes through `makeRequest`, which is a JSend wrapper with JWT refresh and retry logic.
- **PostgREST:** the client never calls `supabase.from()` directly.
- **Storage:** only through the `upload-public-file` edge function.
- **RLS:** enforced server-side only; the client has no RLS assumptions beyond auth.

### The 53 RequestTypes and their callers
Counts below are call sites; the remaining 12 content-read calls are dynamic through `FETCH_REQUEST_MAP` in content-store.
- **Content reads (all through `content-store.fetchContent`):** find-ability-block, -ancestry, -archetype, -background, -class, -class-archetype, -content-source, -creature, -item, -language, -spell, -trait, -versatile-heritage. They support paging with `page_size` and `after_id`.
- **Content writes, used by the homebrew editors through `process/content/content-creation.ts`:** create-ability-block, -ancestry, -archetype, -background, -class, -class-archetype, -content-source, -creature, -item, -language (×3), -spell, -trait (×3), -versatile-heritage, delete-content.
- **Characters:** find-character (×10), create-character (×2), update-character.
- **User:** get-user (×3), update-user (×6), delete-user.
- **Search:** search-data (×3: spotlight, advanced search). Server-side ILIKE filtering, 529 LOC.
- **Content metadata:** get-content-source-stats, get-content-versions.
- **Community content corrections:** create-content-update, find-content-update (×5), update-content-update.
- **Campaign/GM:** find-campaign (×6), create-campaign, reset-campaign-key, remove-from-campaign, gm-add/remove-to-group, gm-regenerate-code, gm-users-in-group, find/create-encounter.
- **Other:** upload-public-file, handle-patreon-redirect, open-ai-request, vector-db-populate/query-collection, report-client-error. Server-only: sync-patreon-memberships.

**What the character builder and sheet need:**
- find-* (all 13 content types)
- find-character, create-character, update-character
- get-user and update-user (user prefs, subscribed sources)
- find-content-source

**What the homebrew editor additionally needs:**
- create-* (14 types), delete-content
- get-content-source-stats
- upload-public-file (artwork; optional)
- find-content-update (drawers show pending corrections; optional)

**Hidden server semantics a local backend must reproduce:**
- Empty `content_sources` means "official published only".
- `find-content-source` hides `user_id != null` rows unless `homebrew: true`.
- `upsertData` with id -1 means insert.
- `handleAssociatedTrait`: creating a class, ancestry, archetype or versatile heritage auto-creates its trait.
- delete cascade.
- Single-row vs array response depends on whether `id` is a scalar.

### Edge functions
59 directories, 6.8k LOC excluding tests. The biggest pieces:
- `_shared/` 3.2k: helpers 984, content.d.ts 705, Patreon ~900, rate-limit 115
- search-data 529
- update-content-update 296
- Everything else is 17–123 LOC.

---

## 2. What a local-only fork entails

**Recommended technique: the "shim" fork.** It keeps the diff against upstream small.

1. **`local-api/` module (new, ~1.5–2.5k LOC).**
   - Write an in-process router that implements the request types above over a local store.
   - Hook it into `makeRequest` with one early branch: `if (LOCAL_MODE) return localApi(type, body)`.
   - Generic `find` and `upsert` (~300 LOC) cover all 13 content types.
   - The rest: associated-trait creation (~100), delete cascade (~80), characters CRUD (~100), search-data port (~300, in-memory filtering; `js-search` is already a dependency), source stats and versions (~60), user and get-user stubs (~60).
2. **Content data (new script, ~200–300 LOC).**
   - Convert `data/data.sql` COPY blocks to JSON. The harness already contains a working COPY parser, `parseContentRows`.
   - Output per table or per source. Ship it as a static asset, or load it into IndexedDB or SQLite on first run.
   - Upstream refreshes `data.sql` about weekly in CI ("[no ci] Update Schema"); re-run the script on each refresh.
   - The full 57.6 MB dump would be roughly 40–50 MB of JSON. Optionally split it into Remaster and legacy packs.
3. **Store.**
   - Official content: read-only JSON.
   - Homebrew sources, homebrew content rows and characters: IndexedDB (Dexie). In a desktop wrapper, use JSON files on disk instead.
   - The content-store's existing IndexedDB cache can stay.
4. **Auth and user stub (~10 files modified).**
   - Return a permanent local `PublicUser` with `is_developer: true`. That unlocks every `hasPatreonAccess` gate, including the 6-character and 1-campaign caps.
   - Make `readSession()` return a fake session.
   - Give `supabase-client.ts` a dummy URL, or remove it.
   - Hide the login, account, Patreon and OAuth routes and the nav entries.
5. **Hide or remove extra features.**
   - Campaigns and GM (4.2k), AI (4.1k), admin and content cleaning (~1.5k), content-update review, encounters, Starfinder (17 files reference SF; hiding SF sources is enough), and dddice (keep a simple local roller).
   - Hiding routes costs about 10 edits. Deleting outright removes ~15–18k LOC but creates more merge conflicts.
6. **Homebrew portability (new, ~300–600 LOC).**
   - WG has **no homebrew export**. Add export and import of a `ContentPackage` (the type already exists: `fetchContentPackage` / `importFromContentPackage`).
   - Watch for ID collisions. Content references other content by numeric id inside operations (`abilityBlockId`, `spellId`, trait ids). Allocate homebrew ids in a high range and remap ids inside operations JSON on import. Rows do have `uuid` columns that could help.
7. **Character file import and export.** This exists already (JSON v4, Pathbuilder by id, FTC/Foundry, legacy WG). Add save-to-file for the desktop build.
8. **Desktop wrapper (optional).** Tauri v2 around the Vite build: about 1–2 days including file-system persistence. The PWA already works offline.

**Size of the shim fork:**
- ~40–60 files modified (most with small edits)
- ~3–5k LOC added
- 0 LOC deleted if routes are hidden, or ~15–18k LOC deleted if the dead features are pruned

**Risks:**
- Subtle server semantics, listed in §1.
- content-store's strict pagination and actor-scope checks (`ensureCacheActor`, `assertCurrentGeneration`) must be satisfied or bypassed.
- `use-character.tsx` (1.0k LOC) carries remote-sync and conflict-recovery logic that becomes dead weight but should still work against the local API.
- 39 Cypress specs assume the Docker stack.
- Upstream churn in the seam files: request-manager has had 17 commits since June 2026, content-store 27, use-character 26.

**Zero-code alternative: Docker self-host.**
- `docker compose up`, run `create-db-docker.sh`, sign up, then run `UPDATE public_user SET is_developer=true`.
- Homebrew works immediately. The cost is 8–9 containers (Kong, GoTrue, PostgREST, Storage, Meta, Edge runtime, Postgres, frontend, optional Studio) and a JWT/keys setup.
- The docs call this a "community-supported skeleton".

---

## 3. Can the engine be extracted?

**Import closure** from `operations.worker.ts`, counting value imports only: **61 files, 16.4k LOC**.

| Area | LOC |
|---|---|
| process/operations | 5.9k |
| schemas | 2.9k |
| process/variables | 2.3k |
| process/content | 1.7k |
| process/items | 1.5k |
| utils | 0.8k |
| process/spells | 0.7k |
| request/auth/supabase leakage via content-store | 0.6k |

**Dependencies:**
- **External:** lodash-es, zod, mathjs, title-case.
- **Leaks:**
  - `@mantine/notifications` in operation-runner (`sendNotification`) and `utils/notifications.tsx`, which is JSX
  - `jotai` and `localStorage` through `auth/user-manager`
  - `@supabase/*` through `request-manager`
  - `window`/`document` in content-store
- **React:** the closure has no React except the notifications JSX file.
- **Seams to cut:** replace content-store (about 15 functions) and notifications. The harness proves this works.
- **Globals:** `variableMap` and the content stores are module singletons keyed by `StoreID` (`'CHARACTER'`, companion ids). That is fine inside a single-threaded worker, but awkward for computing several characters at once; run one worker per character.
- **Hardcoded rules:** conditions (40+ PF2e conditions with cascades and penalties), skill progression, ancestry boosts, and a few hardcoded ids (the Animist apparition trait 4092, core source ids).

**Tests:**
- `npm run test:rules` and friends: 168 `*.test.mjs` files, 52k LOC, ~1,421 test cases. 97 files use the headless `createOperationEngine` harness.
- About 73 of the files are content-migration regressions (Treasure Vault, War of Immortals).
- Engine-generic suites include modifier-math, pf2e-matrix, operation-removal, homebrew-operations, condition-compilation and skill-progression.
- Plus 39 Cypress e2e specs (9.6k LOC) and Deno API tests.
- These tests are the main asset that makes extraction or porting verifiable.

**Code quality:**
- Strict TS with few `any`s: 2–11 per engine file. Zod everywhere.
- Very defensive: cycle limits, removal replay, three-pass conditionals.
- `executeCharacterOperations` is one ~975-line function (operation-controller.ts lines 205–1179). operation-runner is 2.0k LOC.
- The commit history is dominated by two authors (Quzzar 885, Aaron Cassar 387) and is visibly agent-driven: the repo ships `.agents/` and `.codex/` directories and "codex/*" branches, and commit messages read like agent output. The code is agent-friendly but extremely patch-dense, with many one-off content repairs.

---

## 4. Homebrew in WG

**Content types you can create in the UI** (CreateContentSourceModal tabs; each has a Create*Modal):
- actions, feats, items, spells, traits, languages, creatures
- ancestries, heritages, senses, physical features, backgrounds
- classes, class features, archetypes, versatile heritages
- class archetypes (CreateClassArchetypeModal)

**Visual operations editor: yes** (`common/operations/*`, 4.5k LOC). It is a dropdown of 22 operation kinds, each with a form:
- Select, Conditional, Adjust Value, Add Bonus to Value
- Give Feat/Sense/Physical Feature/Heritage/Mode/Class Feature, Give Language/Spell/Spell Slots/Item/Trait
- Define Casting Source, Create/Override/Bind Value, Inject Select Option, Inject Text, Send Notification

The `remove*` operations exist in the schema but have no editor entry. Per-character "Custom Operations" can also be authored in the builder.

**Expressiveness limits:**
- **Conditionals:** variable-state checks only, using the operators INCLUDES, NOT_INCLUDES, EQUALS, NOT_EQUALS, <, >, <=, >= over variables of type num, str, bool, prof, attr and list-str.
  - Multiple conditions are AND-ed. OR requires duplicating branches; the docs' suggestion to nest is actually AND.
  - Conditions use three-pass evaluation, not a fixed-point solver.
- **Bonuses:** `addBonusToValue` handles typed bonuses (item, status, circumstance, untyped) with correct PF2e stacking.
  - **Any bonus that carries `text` is display-only.** `resolveModifierBonuses` puts it into `conditionals` and never into the total.
  - So "+1 circumstance to saves vs fear" is a note under the stat, not a toggleable modifier. There is no roll-context or predicate system like Foundry's roll options.
- **Situational toggles:** these exist only as "modes" (50 rows; the `giveAbilityBlock:::mode` operation). An active mode runs its operations. Conditions (Frightened, Clumsy, …) apply real numeric penalties.
- **Engine variables:** ~166 named variables. Item state (equipped weapon traits, etc.) is reachable only where it is exposed as variables. Unknown variable names fail silently.
- **Content coverage:** 7,161 of ~14,950 ability blocks carry operations; the rest are text-only.

**Import and export:**
- Imports:
  - Pathbuilder "Custom Pack" JSON (classes and class feats, spells, feats; no real operations generated)
  - Foundry pf2e JSON per type (admin-oriented; partly uses OpenAI to classify)
  - character imports: Pathbuilder by id, FTC, legacy WG, JSON v4
- **There is no homebrew export.** Sharing works only through server-side publish, subscribe, or access keys.

---

## 5. Live session tracking already in WG
- HP current and temp; stamina and resolve (variant rule)
- Hero points
- Conditions with values, cascades and numeric effects; dying and wounded
- Rest action, which restores HP by level×Con, focus points, spell slots and innate casts, and advances daily preparations
- Focus points; spell slots with prepare, cast and exhaust; innate casts; staff charges
- Inventory with bulk, encumbrance, invested items, containers and coins
- Experience and level-up confirmation
- Modes as toggles
- Companions, familiars and eidolons
- Notes pages
- Dice roller (built-in plus dddice 3D with a third-party service) and roll history
- PDF export (two templates)

For a session-tracking feature set, this is already essentially complete.

---

## 6. Upstream churn

**Overall commit rate:**
- 1,280 commits from 2025-01-02 to 2026-12-16: about 53 per month on average, with 213 in 2026-10 alone.
- 538 commits since 2026-06-01. Of those, 92 touched the engine or schemas: 160 file-changes, +5.4k/−1.4k lines.
- frontend/src since June: +23k/−9.5k lines.
- Content data and migrations since June: +132k/−76k lines. `data/data.sql` itself is refreshed about weekly.

**Merge outlook:**
- **Shim fork:** expect conflicts mainly in about 10 seam files. Budget about 0.5 agent-day per month for merges; the weekly data refresh is mechanical.
- **Restructured or extracted fork:** upstream engine changes would have to be ported by hand. The engine changes about 15 times per month.

---

## 7. Related repos
- **`a-hodges_wanderers-guide-remaster`:** not a distinct project.
  - It is a shallow single-commit snapshot whose tree hash `3cdce93a…` is identical to upstream commit `e9f4c13a` (2026-10-28).
  - a-hodges is an upstream contributor with 4 commits (Patreon, paragon and staves fixes); this is their PR fork. Ignore it.
- **`wanderers-guide-legacy`:** the v1 app.
  - Express + MySQL/Prisma with jQuery-era JS (~20k LOC in `services/express/js`), using the old "WSC" statements engine.
  - Last commit 2024-04-06. No content dump in the repo. Pre-Remaster only.
  - Not useful beyond historical reference.

---

## 8. Verdict and effort

"Agent-day" means one focused day of autonomous coding-agent work, including verification.

| Path | Agent-days to usable | LOC touched | License | Sync with upstream | Notes |
|---|---|---|---|---|---|
| **(0) Docker self-host, unmodified, flag flipped** | 0.5 | 0 (one SQL UPDATE) | GPL (private use, nothing distributed) | `git pull` | Heavy local stack (9 containers). Immediate homebrew. Good stopgap. |
| **(a) Local-only shim fork of full WG** | **7–11** (local API 2–3, data pipeline 0.5–1, auth/route stubs 1, homebrew export and ID remap 1–2, Tauri 1–2, QA 2–3) | ~40–60 files modified; +3–5k new; optionally −15–18k pruned | GPL-3.0 | ~0.5 day/month; conflicts in ~10 seam files | Fastest to a full-featured, serverless, homebrew-capable desktop app. Inherits WG's limits: text-only situational bonuses, AND-only conditionals. Those can be extended later in our own fork. |
| **(b) Extract engine + content, build a new UI** | 25–45 (engine headless in 1–2; UI for builder, sheet, drawers, content browser, homebrew and operation editor ≈ 45–60k LOC in WG) | ~16k engine LOC carried; +25–40k new UI | Still GPL-3.0 (engine is GPL) | Hard: engine churn ~15 commits/month to port by hand | Worst trade-off: the same license as (a), most of the work redone, and harder syncing. Only sensible if the WG UI were unacceptable. |
| **(c) New app, own engine** (Foundry pf2e data or own format) | 40–80 for comparable coverage; MVP (core classes, builder, sheet, basic homebrew) 15–25 | 30–60k new | Can be MIT (data under ORC/OGL from Foundry packs) | None needed; data updates come from Foundry packs | Cleanest architecture. A modifier/predicate system can be designed in from day one. Mechanics coverage per class and feat is the long tail. |

**"Base only the content on WG" (new engine that interprets WG's operations JSON).**
- This combines the disadvantages of (b) and (c).
- The operation semantics are defined by the 16k-LOC engine, including three-pass conditionals, removal replay, skill progression and selection trees, so a reimplementation must match all of it.
- The data's license status inherits WG's GPL ambiguity.
- Not recommended.

**Recommendation:**
- If GPL is acceptable (it is open source; it only blocks MIT), choose **(a) the shim fork**. Optionally use (0) for the first session or two.
- If MIT is a hard requirement for eventual publication, choose **(c)**. WG then serves as a *design reference* (operation types, variable catalogue, condition rules, test scenarios), not a code or data source.
- (b) is not recommended.
