# Self-host Wanderer's Guide now, build later

No hosted Pathfinder 2e builder lets you create homebrew for free. That makes your complaint accurate, and it points to a two-track plan. **Track 1 is to self-host Wanderer's Guide (WG) this week.** WG is GPL-3.0 open source. Its repository ships a **57.6 MB Postgres content dump covering 104 sources**, including Player Core 1 and 2, GM Core, War of Immortals and Impossible Magic: about 15,000 feats and abilities, 2,700 spells and 7,200 items. Its Patreon paywall on homebrew and on more than six characters is a code check that you can switch off in your own database ([WG repo](https://github.com/wanderers-guide/wanderers-guide)). **Track 2 is a lightweight, local-first app with its own rules engine, built from Foundry VTT's pf2e data.** Start it only if real use shows that WG's heavy Supabase stack, homebrew language or interface doesn't suit you. The Foundry data is the most current machine-readable PF2e dataset, with every entry tagged by book, licence and Remaster status, and about 40% of feats carry machine-readable mechanics ([foundryvtt/pf2e](https://github.com/foundryvtt/pf2e)). The catch on Track 1 is that **nobody in this research ran WG's Docker stack.** Its own docs call it a "community-supported skeleton", so it gets a 1–3 day timebox. The catch on Track 2 is effort: roughly 2–3 months of focused single-developer work for a good minimum viable product (MVP), and the long tail never fully ends. Licensing is a non-issue for a private personal tool. It only becomes real work if you publish the app. Development should not start until you've made the decisions listed at the end.

## Every hosted builder charges for homebrew, but two open codebases don't

On the hosted site, Wanderer's Guide blocks homebrew creation unless your account has "Wanderer" Patreon tier or higher. The check runs both in the page and on the server: the `create-content-source` function calls `hasPatreonAccess(user, 2, { throwOnFailure: true })` ([create-content-source](https://github.com/wanderers-guide/wanderers-guide/blob/main/supabase/functions/create-content-source/index.ts)). **Free accounts are also capped at 6 characters and 1 campaign**, enforced server-side ([WG repo](https://github.com/wanderers-guide/wanderers-guide)). Pathbuilder 2e is free on the web, but "creating and using custom buffs/adding custom packs" needs the paid Full Unlock ([GitLab #917](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/917)). That is a one-time purchase per platform; iOS is $6.99 ([App Store](https://apps.apple.com/us/app/pathbuilder-2e/id6740821064)). Pathbuilder is closed source, and creators say its custom effects "aren't super flexible" ([Patreon](https://www.patreon.com/posts/necromancer-pf2e-117726214)). Hero Lab Online charges a subscription plus per-book fees, and has "no editor for Online" ([Wolflair forums](https://forums.wolflair.com/threads/support-for-homebrew-content.69084/)). Pathfinder Nexus/Demiplane sells every book separately, and one user estimated the full library at over $1,000 ([Demiplane FAQ](https://forums.demiplane.com/t/pathfinder-nexus-frequently-asked-questions/28/186)).

Foundry VTT is the honest near-miss. Its pf2e system is free and Apache-2.0, and homebrew through Rule Elements is unlimited. But the Foundry licence itself costs **$50 one-time** ([Foundry](https://foundryvtt.com/purchase/)), and you get a virtual tabletop (VTT) interface rather than a guided builder. If "without paying" really means "no subscription", Pathbuilder's ~$6 unlock or Foundry's $50 are the cheapest no-code answers. Neither is free, and neither is fully customisable.

The open-source field from late 2026 offers little to fork. Hearthbook (an offline single-file PWA) and Heroes Heaven (Tauri, with homebrew authoring and imports) both look capable, but **neither has a licence, so by default all rights are reserved and they can't legally be forked** ([Hearthbook](https://github.com/Hrovatic/Hearthbook), [Heroes Heaven](https://github.com/guybirinbom-hub/Heroes-Heaven)). They are still useful as proof that one person can build a local, offline Remaster builder. pf2e-mcp (Apache-2.0) is built around an AI assistant rather than a user interface ([pf2e-mcp](https://github.com/rjenks/pf2e-mcp)). Pf2eTools is MIT-licensed but **declared itself in "Stagnation" in 2023** because the Remaster made books "broadly unconvertable". It has only 58 Player Core 2 feats, no PC2 class files and no mechanics encoding ([Pf2eTools](https://github.com/Pf2eToolsOrg/Pf2eTools)). That leaves two serious foundations: Wanderer's Guide's code and data, and Foundry pf2e's data.

## Two assets do the heavy lifting: WG's database and Foundry's encoded mechanics

**Earlier notes conflicted on whether WG's content ships in the repo. It does:** `data/data.sql` is 57,649,735 bytes, sits next to a 100 KB `schema.sql`, and loads through `./data/create-db-docker.sh` ([WG data/](https://github.com/wanderers-guide/wanderers-guide/tree/main/data)). The sources include the Remaster core (Player Core, Player Core 2, GM Core, NPC Core, Monster Core 2) and recent books (Divine Mysteries, War of Immortals, Tian Xia, Impossible Magic, Feybound). Many legacy books are marked "(backport)", and some are still "(in progress)", for example the Advanced Player's Guide and Secrets of Magic. Starfinder 2e sources are included too. Each row carries an `operations` array: WG's declarative rules language, which reads and writes about 166 named, typed variables such as `SKILL_ATHLETICS` and `ATTRIBUTE_STR`. Player choices are stored in a flat `selections` map on the character, so a build can be replayed from scratch ([operations guide](https://github.com/wanderers-guide/wanderers-guide/blob/main/docs/guides/operations.mdx)). Homebrew is simply another `content_source` with a `user_id`, switched on per character ([content-data guide](https://github.com/wanderers-guide/wanderers-guide/blob/main/docs/guides/content-data.mdx)).

Foundry's pf2e repository has a different strength. It holds about **6,486 feats, 6,005 equipment items, 2,036 spells, 882 class features, 357 heritages, 547 backgrounds, 54 ancestries and all 29 classes**, from alchemist to runesmith. Each is a JSON file with a `publication {title, license, remaster}` block and a `rules` array of Rule Elements ([packs/pf2e](https://github.com/foundryvtt/pf2e/tree/v14-dev/packs/pf2e)). The project releases every 1–3 weeks; v8.7.2 came out on 28 November 2026. How much of the content has automated mechanics depends on what the sheet needs. Heritages are 88% automated, class features 70%, passive ancestry feats 71% and feats overall 40%. Spells are only 0.6% automated, but they keep damage, area, save and heightening in structured fields instead ([packs/pf2e](https://github.com/foundryvtt/pf2e/tree/v14-dev/packs/pf2e/feats)). Two weaknesses matter for a builder. **Prerequisites are free text in 4,024 feats.** Descriptions are full of Foundry-specific markup tags, with `@UUID[...]` alone in 9,838 of them.

| Source | Remaster coverage | Mechanics encoded | Licence of code / data | Builder-readiness |
|---|---|---|---|---|
| **WG `data.sql`** | 104 sources incl. PC1/PC2/GM Core through Feybound (Nov 2026); some legacy "(in progress)" | Yes: operations + variables; prerequisites parsed heuristically | GPL-3.0 code; content licence not stated in repo | Ready-made for WG itself; needs conversion to reuse elsewhere |
| **Foundry pf2e packs** | ~100 sources per feat pack; superseded legacy items removed (kept in a separate Legacy Content module) | Yes: ~40 Rule Element types, predicates, formula language | Apache-2.0 code; items tagged ORC/OGL | Best seed for a new engine via a converter |
| **Archives of Nethys (AoN)** search index | Everything, legacy and Remaster, with `legacy_id`/`remaster_id` links | No (text plus a few fields) | Community Use Policy (CUP) site; undocumented endpoint | Reference links and cross-checks only |
| **Pf2eTools / Pf2ools** | Stalled; no PC2 classes / no PC1–PC2 at all | No | MIT scripts | Schema ideas only |

Sources: [WG repo](https://github.com/wanderers-guide/wanderers-guide), [Foundry packs](https://github.com/foundryvtt/pf2e/tree/v14-dev/packs/pf2e), [AoN Elasticsearch](https://elasticsearch.aonprd.com/aon/_search), [Pf2ools](https://github.com/Pf2ools/pf2ools-data).

The two rules engines differ in ways that matter for homebrew. Foundry has the richer conditional language. Its predicates support and/or/not/xor and numeric comparisons over a set of string "roll options", and the logic lives in a ~250-line file that depends only on `remeda`, so it is portable ([predication.ts](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/system/predication.ts)). It also has correct typed-bonus stacking ([modifiers.ts](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/actor/modifiers.ts)). But **the engine can't be lifted out as a library**. `RuleElement` extends Foundry's `DataModel`, effects write to raw internal data paths, rule order depends on numeric `priority`/`phase` values, and choices are stored inside copies of items rather than in a replayable log ([base.ts](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/rules/rule-element/base.ts)). WG's design suits a builder better: named variables, a flat choice log, and an engine that runs in the browser in a Web Worker. Its costs are AND-only conditions, selections keyed by random UUIDs (WG had to add aliases when content was restructured), "fails silently on unknown variable names", and about 6,200 lines of special-case engine code ([operations guide](https://github.com/wanderers-guide/wanderers-guide/blob/main/docs/guides/operations.mdx)). Any new engine should combine **WG's named variables and choice log with Foundry's predicates and typed modifiers**.

## Ranked options: run WG now, build only if it falls short

| Rank | Option | Time to a usable tool | Ongoing burden | Content breadth | Homebrew | Main risk |
|---|---|---|---|---|---|---|
| **1 (recommended)** | **Hybrid: A now, then a decision gate, then B only if needed** | Days (via A) | Low until you commit to B | WG's 104 sources immediately | Free immediately (via A) | You may never need B, which is a good outcome |
| 2 | **A: self-host WG via Docker, de-gated** | 1–3 days if the stack works | Running 9 containers; pulling upstream data updates | Broadest available today | Full WG editor, operations language | Docker "skeleton" unverified; Supabase debugging is hard |
| 3 | **A2: fork WG's frontend and engine onto a local store** | ~4–8 weeks (judgment) | Merge conflicts with a two-maintainer, high-churn upstream (1,280 commits since Jan 2025) | Same as A | Same as A | Large, specialised codebase; GPL-3 if distributed |
| 4 | **B: new local-first app seeded from Foundry packs** | ~2–3 months to MVP (judgment) | You own engine correctness and the converter forever | Foundry's full catalogue via converter | Designed exactly to your needs | Long-tail rules (spellcasting, companions, battle forms) |
| — | Pay instead: Pathbuilder unlock (~$6) or Foundry ($50) | Immediate | None | Broad | Limited (Pathbuilder) / unlimited but VTT-style (Foundry) | Violates "free" |

**Option A is the fastest route to everything you asked for**, as long as the stack runs. The documented path is to copy `.env`, generate a JWT secret and anon/service keys, run `docker compose up -d`, then run `./data/create-db-docker.sh`. The app is then served on port 3000, and the Patreon integration is disabled by default ([WG Docker docs](https://docs.wanderersguide.app/docker)). Disabling Patreon does not lift the gates; it only means nobody has a tier. **The bypass is the `is_developer` or `is_community_paragon` flag**, which grants access level 2 in `hasPatreonAccess` ([patreon.ts](https://github.com/wanderers-guide/wanderers-guide/blob/main/frontend/src/utils/patreon.ts)). Setting it on your own user row in your own Postgres should unlock homebrew creation and unlimited characters. Patching the check out is equally legal under GPL-3. All of this comes from reading the code, not from running it. The stack has nine containers (nginx, Kong, GoTrue, PostgREST, storage, postgres-meta, edge-runtime, optional Studio, Postgres 15). The docs say it targets Supabase cloud and is "not a production deployment" ([docker.md](https://github.com/wanderers-guide/wanderers-guide/blob/main/docs/docker.md)). Using it from a phone at the table also means exposing it on your network, with TLS. Timebox the attempt to 1–3 days. If it fails inside Kong or GoTrue, don't sink weeks into it.

**Option A2 is a middle path, not a shortcut.** The operations engine already runs in the browser on cached content, so replacing `makeRequest` and the ~40 Supabase edge functions with an IndexedDB store loaded from a JSON conversion of `data.sql` is a bounded refactor. You also strip out auth, campaigns, Patreon, AI and dice integrations. It keeps WG's homebrew UI, PDF export and importers for Pathbuilder and Foundry. But you inherit the whole codebase, including ~8.5k lines of operation and variable code, Starfinder special cases and silent-failure semantics. And since the upstream maintainers commit heavily, merging their changes will be a recurring chore. Choose A2 over B only if you like WG's interface but can't stand its backend.

**Option B is the right build if you build at all.** It gives a clean, small, local-first tool that you control fully, with homebrew designed in from the start rather than bolted on. Its code can carry any licence you like, because Foundry's code is Apache-2.0 and is reused only as data plus a ported predicate module. Its real cost is not the arithmetic. The hard parts are converting thousands of entries and the long tail of spellcasting variants, companions, battle forms, kineticist and inventor. WG's operations engine alone has grown to about 6,200 lines of such special cases ([WG operations](https://github.com/wanderers-guide/wanderers-guide/tree/main/frontend/src/process/operations)). Building B by hand-encoding content would be a mistake. Building it around an automated Foundry-to-internal-format converter, with "not automated" fallbacks, makes it feasible.

**The recommended plan is the hybrid.** Get A running first, and use it for 2–4 weeks with your real characters and homebrew. Then hold a decision gate with explicit criteria. Did the stack stay healthy? Could you express your homebrew in WG's operations editor? Were the numbers right against hand-checked builds? Is a 9-container server acceptable compared with a file on your laptop or phone? If A passes, stop there, or make only small patches. If it fails, start B, using WG's working app as the reference for correctness and user experience. Characters can move over through WG's JSON export or a Pathbuilder JSON import, a format WG, Pathmuncher and Heroes Heaven all already accept ([Pathmuncher](https://github.com/MrPrimate/pathmuncher)).

## Private use is legally simple; publishing creates four obligations

For a tool that runs only on your own machines, **licensing exposure is practically nil**. Copying Foundry or WG data for personal use is not redistribution. The rules change once the app or its bundled data goes public, for example as a GitHub repository.

The **ORC License** covers Remaster mechanics: classes, feats, spells, items, conditions and "creating or filling in character sheets". It is perpetual and irrevocable, explicitly includes database extraction rights, and works "in all media". It requires four notices: the ORC notice, attribution for every upstream licensor, a Reserved Material notice and an Expressly Designated material statement. Its share-alike clause means bundled data must stay ORC, although your code can carry its own licence ([ORC License PDF](https://downloads.paizo.com/ORC_LicenseFINAL.pdf)). **Proper nouns are not covered by ORC.** Deities, Golarion locations, named characters and setting text are Reserved Material, and so is all artwork. **Legacy content** (Core Rulebook, APG and so on) remains usable under OGL 1.0a, which needs its full text and a Section 15 list ([AoN Licenses](https://2e.aonprd.com/Licenses.aspx)). Paizo has said it does not believe OGL 1.0a "can be 'deauthorized,' ever" ([Paizo blog](https://paizo.com/community/blog/v5748dyo6vh12)).

**Paizo's Community Use Policy (CUP)** is what lets a fan tool "descriptively reference" proper names. It explicitly covers software. Its conditions: the tool must be free with no paywall (donations and ads are allowed), it must carry Paizo's exact notice, it must not imitate Paizo trade dress, and it may use no rulebook art except the Community Use Package ([CUP PDF](https://downloads.paizo.com/CommunityUsePolicy.pdf)). Do not rely on Paizo's newer Fan Content Policy: it excludes "character builder, rules database" projects ([Fan Content Policy](https://paizo.com/licenses/fancontent)).

Two caveats are specific to these sources. First, **Foundry's and AoN's partnership rights with Paizo do not transfer to you.** A reuser inherits only Apache-2.0 for code, ORC/OGL for mechanics, and the CUP for names. Image paths in the Foundry JSON should be stripped ([pf2e README](https://github.com/foundryvtt/pf2e/blob/v14-dev/README.md)). Second, **WG's repository states no content licence** for `data.sql`, and anything you derive from WG's code must stay GPL-3 if distributed. If you might publish, follow pf2e-mcp's pattern and download Foundry data on the user's machine at install time instead of bundling it. That shrinks what you redistribute and keeps the data current ([pf2e-mcp](https://github.com/rjenks/pf2e-mcp)). None of this is legal advice. The practical point is that the private-versus-public decision should be made before any code is written, because it decides whether you bundle data or fetch it.

## The Remaster changes the data model, not just the numbers

The Remaster (Player Core and GM Core in November 2023, Player Core 2 in August 2024) changed the game's structure, so a builder that gets it wrong produces wrong sheets.

**Attributes are modifiers, not scores.** A boost adds +1, but once a modifier is already +4 or higher it gives a "partial boost", and two partials make +1 ([Paizo forums](https://paizo.com/threads/rzs43um7)). Foundry implements this as `mod += mod >= 4 ? 0.5 : 1` followed by truncation, with boosts from ancestry, background, class key attribute, four free boosts at level 1, then sets at levels 5, 10, 15 and 20, plus an optional gradual-boost variant ([character document.ts](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/actor/character/document.ts)). A known erratum: Player Core prints the class key-attribute boost as +2, but the intended value is +1 ([Paizo forums](https://paizo.com/threads/rzs43x23)).

**Alignment is gone.** It is replaced by edicts and anathema, holy/unholy traits and sanctification. Good and evil damage became spirit damage, and positive and negative energy became vitality and void ([RPGBot](https://rpgbot.net/p2/remaster-transition-guide/)). **Magic was reorganised.** Spell levels became ranks. Seven of the eight schools are gone, with illusion surviving as a trait. Spell components became the concentrate and manipulate traits. Witch patrons and wizard schools were redesigned ([Foundry Remaster wiki](https://github.com/foundryvtt/pf2e/wiki/Remaster-Changes)). Any focus-spell grant adds a Focus Point ([RPGBot](https://rpgbot.net/p2/remaster-transition-guide/)). **Hundreds of things were renamed**: Attack of Opportunity became Reactive Strike, magic missile became force barrage, Infernal became Diabolic, ki became qi, aasimar and tiefling became nephilim, and half-elf and half-orc became the aiuvarin and dromaar versatile heritages ([Foundry Remaster wiki](https://github.com/foundryvtt/pf2e/wiki/Remaster-Changes)).

For the data model, every entry needs `source`, `license` and a Remaster status, plus `legacyOf`/`replacedBy` links so you can search by old names. AoN's `legacy_id`/`remaster_id` fields provide those links ([AoN index](https://elasticsearch.aonprd.com/aon/_search)). Classes need versioned "chassis", for example the CRB alchemist and the PC2 alchemist. Each character needs a content policy: "Remaster only", "Remaster plus legacy books never reprinted" (organised play's default, in which same-name reprints act as errata ([Lorespire](https://lorespire.paizo.com/tiki-index.php?page=pfs2guide._.Pathfinder-2e-Remaster))), or "legacy". Beware of Foundry's `remaster` flag: it means "valid under Remaster rules", not "printed in a Remaster book". Rage of Elements is OGL but flagged `remaster:true`. Foundry also *deleted* superseded legacy items, so offering legacy options means also ingesting the separate PF2e Legacy Content module, which is frozen at roughly system 5.9 schemas ([Legacy Content](https://foundryvtt.com/packages/pf2e-legacy-content)).

## Architecture for Track B: a pure engine, data packs and a small effect language

### A pure function computes the sheet from a choice log

The core is a framework-agnostic TypeScript function, `derive(characterLog, contentIndex, variants) → Sheet`, recomputed on every change and run in a Web Worker if needed. It uses **fixed, explicit phases instead of author-visible priorities**:

1. Resolve the enabled packs and patches.
2. Collect the build's entities.
3. Expand grants and choices, with cycle and depth limits as in WG.
4. Calculate attributes.
5. Calculate proficiency ranks.
6. Generate roll options.
7. Collect and stack typed modifiers.
8. Calculate derived values: HP, AC, saves, skills, DCs, Strikes, spell DCs and Bulk.
9. Produce a validation report.

Every number carries a **breakdown** showing which source contributed which modifier, whether each modifier was applied or suppressed, and why. That is what makes homebrew debuggable. The stable "chassis" math is hand-written and unit-tested; Foundry's code is the reference for each formula:

- proficiency is rank bonus 0/2/4/6/8, plus level if trained;
- HP is ancestry HP + (class HP + Con) × level;
- a DC is 10 + the modifier;
- AC applies the armour's Dex cap;
- Bulk limits are 5+Str and 10+Str;
- Automatic Bonus Progression (ABP) and Proficiency Without Level (PWoL) tables
([modifiers.ts](https://github.com/foundryvtt/pf2e/blob/b81a14a966c91851b909f5e479ed054e44a58656/src/module/actor/modifiers.ts)).

Everything per-class or per-feat lives in data.

**A character is a choice log keyed by stable, content-relative IDs**, for example `"core:feat/canny-acumen#save": "will"` or `"L2.class": "core:feat/..."`. It is not a set of baked item copies. This makes retraining, leveling down, undo, diffing, content migration and git-friendly files straightforward, and it avoids both Foundry's baked-in choices and WG's orphaned UUIDs. Variants (Free Archetype, ABP, PWoL, gradual boosts, dual class) are per-character toggles that add feat slots or modifiers.

### Effects use roughly 20 declarative kinds and Foundry-style predicates

All content, official and homebrew, uses one effect language:

- `modifier` (typed, optionally predicated);
- `proficiency`;
- `attribute`;
- `grant`;
- `choice`, which merges Foundry's ChoiceSet and WG's select;
- `rollOption`;
- `sense`, `speed`, `iwr` (immunities, weaknesses, resistances), `language`, `size`, `strike`;
- `spellcasting`, `spell`, `focusPool`, `resource`;
- `note` as the fallback for anything not automated.

Targets come from a **closed, documented catalogue of selectors** (`skill:athletics`, `save:*`, `ac`, `strike-damage`) rather than raw data paths, which fixes the problem the Foundry wiki itself names ("no master list of actor data paths"). Values use a tiny, safe expression language such as `ternary(gte(level,17),3,2)`. There is **no `eval` and no user scripts**. Predicates port Foundry's semantics, so they behave the same way. Prerequisites become structured predicates where an auto-parser can handle the common patterns ("trained in X", "Strength +2", named feats), and the rest show "unchecked" rather than being silently trusted. That improves on both Foundry's free text and WG's heuristic matcher ([prereq-detection](https://github.com/wanderers-guide/wanderers-guide/blob/84abdf148aa97f5c42105e2a6b147f15f20e4e66/frontend/src/process/variables/prereq-detection.tsx)). A homebrew feat then looks like this:

```json
{ "id": "hb.mytable:feat/iron-gut", "kind": "feat", "level": 1, "traits": ["general"],
  "prerequisites": { "gte": ["attribute:con:mod", 2] },
  "effects": [
    { "kind": "modifier", "target": "save:fortitude", "type": "circumstance", "value": 1,
      "predicate": ["poison"], "label": "vs. poison" },
    { "kind": "iwr", "mode": "resistance", "type": "poison", "value": "max(1, floor(level/2))" } ] }
```

### Content arrives through a converter, and homebrew is just another pack

A `content-tools` pipeline sparse-clones Foundry's `packs/pf2e` at a pinned release tag and maps the common Rule Elements onto the internal kinds:

| Foundry Rule Element | Internal kind |
|---|---|
| FlatModifier | `modifier` |
| ActiveEffectLike `upgrade` on `.rank` paths | `proficiency` |
| ChoiceSet | `choice` |
| GrantItem | `grant` |
| BaseSpeed | `speed` |
| Sense | `sense` |
| Resistance, Weakness, Immunity | `iwr` |
| MartialProficiency | `proficiency` |
| Strike | `strike` |

Anything unmapped is kept as raw `foundryRules` and flagged "not automated". The pipeline also strips or renders Foundry's markup tags, keeps the `publication` block for filtering, and emits a versioned JSON bundle plus a client-side search index. Diffing by `_id` between release tags gives clean update notes. **Homebrew packs** use the same zod-validated format, with a manifest of `{id, version, license, dependsOn}`. A homebrew pack can *add* entities, *patch* existing ones by ID (house rules, errata) and *extend* choice lists (borrowing WG's `injectSelectOption`), layered in a user-defined order. Authoring tools:

- a form editor generated from the schema;
- a raw JSON/YAML mode with JSON Schema autocomplete;
- "clone and modify" for any official entry;
- a live stat-diff preview against a test character;
- single-file pack export and import;
- a validation report with no silent failures.

### Stack: TypeScript monorepo, offline-first web app, no backend

| Layer | Choice | Why |
|---|---|---|
| Engine | Pure TypeScript, zod schemas, vitest, golden-character tests | Portable and testable; the same zod schemas give types, runtime validation and JSON Schema |
| App | Vite + React (or Svelte) offline-first web app (PWA) | Works on laptop and phone browsers; offline; free to host as static files |
| Storage | IndexedDB (Dexie) plus JSON import/export; optional folder sync | Multiple characters locally, with no account and no server |
| Desktop (optional, later) | Tauri wrapper storing plain JSON files | Git-friendly files, small binary |
| Interop | Pathbuilder JSON import, WG JSON import, Markdown export | Migration plus golden tests; the Markdown export with YAML frontmatter covers the low-priority Obsidian use |

For golden tests, Pathmuncher's repository ships about 20 real Pathbuilder exports with precomputed totals as test fixtures ([Pathmuncher](https://github.com/MrPrimate/pathmuncher)). A running WG instance from Track 1 is a second reference to check against.

## Roadmap: a two-to-three-month MVP behind a cheap first phase

The effort figures below are judgment for one focused developer (or a developer working with an AI coding assistant), not measured data. Comparable projects publish no effort figures.

| Phase | Scope | Rough effort | Exit criterion |
|---|---|---|---|
| **0. Spike and gate** | Self-host WG, set the developer flag, enter 2–3 real characters plus one homebrew feat; in parallel, sparse-clone the Foundry packs and inventory Rule Element coverage | 1–3 days, then 2–4 weeks of use | Go/no-go on Track B |
| **1. Engine core** | Attributes with partial boosts; proficiencies; HP/AC/saves/Perception/skills/DCs; typed stacking with breakdowns; predicates; feat-slot scheduling including Free Archetype; standard Strikes with runes | 2–3 weeks | Golden fixtures match |
| **2. Content pipeline** | Foundry converter, markup-tag handling, publication filters, bundle and search index, "not automated" flags | 2–3 weeks | Every class and ancestry builds to level 20 without errors |
| **3. Builder and roster** | Character list, ancestry/background/class creation flow, level-up, choices, inventory and Bulk, JSON import/export, offline PWA | 3–4 weeks | You can manage your real party |
| **4. Homebrew** | Pack format, form and JSON editors, clone-and-modify, live preview, pack export | 2–3 weeks | Your existing homebrew expressible without code |
| **5. Depth (ongoing)** | Full spellcasting (prepared, spontaneous, innate, focus, rituals), companions and familiars, ABP/PWoL/dual class, structured prerequisites across the catalogue, legacy content module, Pathbuilder/WG import, PDF and Markdown export, Tauri | Months; open-ended | Parity on the features you actually use |

Phases 1–4 add up to roughly **9–13 weeks to an MVP** that beats hosted WG on homebrew freedom and portability. It still trails WG on spellcasting depth and companions until Phase 5. Plan for that gap honestly, for example by keeping the WG instance running for casters until Phase 5 lands.

## Decisions you must make before development starts

| # | Decision | Options | Recommended default |
|---|---|---|---|
| 1 | Which track | A only / hybrid A then B / A2 / B now | **Hybrid**, with a gate after Phase 0 |
| 2 | Private or public | Personal only / public open-source repo | Personal first; if you might publish, fetch data at install time rather than bundling it |
| 3 | Where it runs | Laptop browser / phone at the table / desktop app / self-hosted server | Offline PWA (covers laptop and phone); Tauri later |
| 4 | Content policy | Remaster only / Remaster plus unreprinted legacy / include superseded legacy / include Starfinder 2e | Remaster plus unreprinted legacy, as a per-character toggle |
| 5 | Variant rules needed | Free Archetype, ABP, PWoL, gradual boosts, dual class, ancestry paragon | Free Archetype in the MVP; others in Phase 5 unless your table uses them |
| 6 | Scope of play mode | Builder and sheet only / live tracking (HP, conditions, slots, focus, hero points) / dice | Sheet plus basic live tracking; no dice |
| 7 | Homebrew depth | Notes only / structured effects / Foundry Rule Element compatibility | Structured effects; import Foundry Rule Elements, don't author them |
| 8 | Interop | Pathbuilder JSON, WG JSON, Pathbuilder custom-pack import | Pathbuilder and WG character import; skip custom packs (undocumented format) |
| 9 | Sync across devices | None / file-based / WebDAV or git / hosted backend | File-based export first; no backend |
| 10 | Time budget and builder | Who writes it, and how many weeks you accept before it's useful | Settle this before Phase 1, because it decides whether B is realistic |

## Conclusion

The research points somewhere unexpected. The paywalls on homebrew are business-model choices, not technical limits, and Wanderer's Guide's own GPL licence lets you remove its paywall legally. The cheapest correct answer to "free homebrew character builder" may therefore be an afternoon with Docker, not a software project. Building your own tool is still worthwhile for one specific reason: to own a clean, portable, local-first homebrew format and engine. It is not needed to get free content. The ecosystem has already produced the data: Foundry's tagged packs and WG's database. The scarce resource is a well-designed engine with explicit phases, readable breakdowns and validation that never fails silently.

What remains uncertain is narrow but decisive. Does WG's Docker stack run end to end? Does the developer flag lift the gates at runtime? How much of your homebrew fits WG's operations language? The Phase 0 spike answers all three within days. Don't plan development until it does.
