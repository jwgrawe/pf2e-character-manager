# Roadmap

Effort figures are rough judgement in "agent-days": one focused day of AI agent work, including verification. The engine foundation is Pioneer ([ADR 0005](decisions/0005-engine-foundation.md)).

| Phase | Scope | Exit criterion |
|---|---|---|
| **0. R&D spikes** *(done)* | Hands-on tests of Pioneer and OCF (tests, correctness against Pathbuilder exports and Foundry pregens, homebrew test cases); a Tauri 2 toolchain spike and Windows build path | ADR 0005 accepted |
| **1. Engine and workspace** *(in progress)* | Vendored Pioneer engine as Bun workspaces (done); fix [engine backlog](engine-backlog.md) bugs E1–E7 and features F1–F3; golden-character tests; homebrew test cases HB-1 to HB-5 as automated tests | Golden characters match; HB-1 to HB-5 pass |
| **2. Content pipeline** | Foundry → our-format converter pinned to a release; overlays for known gaps (spellcasting tables, spell grants, archetypes); licence metadata and notices | Every Remaster class and ancestry builds to level 20 without errors |
| **3. Desktop app: roster and builder** *(feature-complete; see [desktop.md](desktop.md))* | Tauri shell; library folder; character list; creation flow; level-up; choices; inventory and Bulk; sheet with breakdowns | The owner can rebuild their level-3 character |
| **4. Live tracking** *(feature-complete; see below)* | HP and temp HP, conditions, spell slots, focus and hero points, daily preparations (including item modes) | Usable during a session |
| **5. Campaigns and homebrew editor** *(part 1 done: profiles, optional rules, timeline, free text)* | Part 1: campaign profiles (books, legacy content, homebrew, optional rules, lock) with an impact check; the GM Core optional rules; a levels 1–20 timeline; notes, custom entries and labelled manual adjustments. Part 2: form-based editor for feats, items, spells, ancestries, heritages, backgrounds and deities; clone-and-modify; live preview; pack export/import | HB-1 to HB-5 authored entirely in the UI |
| **6. Breadth and polish** | Legacy module; deities, companions, familiars; Windows installer via CI; macOS/Linux builds; optional Pathbuilder import; optional Markdown export | Ongoing |

### Phase 3 status

| Item | Status |
|---|---|
| Shell, library folder, character list, sheet with breakdowns, About & licences | Done |
| Creation wizard: ancestry → heritage → background → class → attributes → skills → feats → spells → equipment (15 gp) → details, with a live sheet | Done |
| Attribute boosts: partial boosts and voluntary flaws | Done |
| Alternate ancestry boosts | Done (domain slot `alternate-boosts:1:ancestry`; a checkbox on the wizard's attribute step) |
| Level-up 2–20: feats, skill increases, boosts at 5/10/15/20, class feature choices, prepared spells; editing earlier picks with "needs re-selection" | Done |
| Character management: rename, duplicate, delete with confirmation; atomic saves; the last 10 versions kept in `characters/.history/` | Done, with **History…** to restore a version |
| Homebrew in the library: compiled packs and YAML/JSON sources compiled on load; problems shown as file › entry › path; enabled per character; Reload; shipped sample; saving homebrew embedded in an imported file | Done |
| Inventory on the sheet: add, remove, carry, invest (limit 10), Bulk and encumbrance, coins; item and build modes | Done |
| Exit criterion: the owner rebuilds their level-3 character | Waiting on the owner |

### Phase 4 status

| Item | Status |
|---|---|
| Play mode, a view of its own beside the sheet, with the session's numbers above the fold at 1280×800; tabs for spells, skills, items and the log | Done |
| Hit Points, damage types against immunities, weaknesses and resistances, healing, temporary Hit Points; dying, wounded, doomed and recovery checks | Done |
| Conditions, with their effects on the sheet listed | Done |
| Spell slots (with curriculum and font pools), focus and hero points, innate spells' daily casts, per-day uses, tracked resources | Done |
| Rest, daily preparations (item modes, prepared spells), Refocus, Start session | Done |
| Undo and redo with an action log | Done (session only) |
| Play state saved in the character file: debounced, flushed on close, history kept at most every 15 minutes | Done |
| Header hierarchy (HP, AC, saves and Perception before attributes); dark theme by default with a light / follow-system setting | Done |
| Builder picks under 200 ms | Median 145 ms; p90 230 ms |
| Exit criterion: usable during a session | Waiting on the owner |
| Which prepared spell was expended (slots are counted per rank and pool) | Done in Phase 5 part 2 (play state `expended`, schema 32) |

### Phase 5 part 1 status

| Item | Status |
|---|---|
| Campaign profiles in `library.json` v2 (books by name with descriptions, Remaster and legacy apart, legacy content off by default, homebrew with compile errors, house-rule notes); create, rename, duplicate, delete with reassign, default profile, lock | Done ([ADR 0012](decisions/0012-campaign-profiles.md)) |
| Characters migrate into a Default profile (library.json v1 → v2, character file `manager` member v0 → v1), tested | Done |
| Character list grouped or filtered by profile; move a character to another profile | Done |
| Impact check before changing a profile with characters (numbers before → after, picks that need re-selection, choices gained and lost, new problems) | Done: 8 characters in 1.2–1.3 s, 20 in 2.8–3.3 s in the browser worker |
| Optional rules: Free Archetype, Automatic Bonus Progression, Proficiency without Level, Gradual Ability Boosts, Dual Class, Ancestry Paragon | Done, all six, with tests that assert numbers and slots |
| Levels 1–20 timeline on the build page (choices by kind, filled / open / invalid / planned, class features, current level) | Done |
| Notes in named sections, notes on picks and items, custom entries | Done |
| Labelled manual adjustments as typed modifiers (stacking, breakdowns, on/off, target validation) | Done |
| Dual Class with two spellcasting classes; optional rules in combination | Untested |

### Phase 5 part 2 status (spellcasting, class abilities, inventories)

See [ADR 0013](decisions/0013-spellcasting-class-abilities-inventories.md).

| Item | Status |
|---|---|
| One spellcasting block per source on the sheet and in play: class, archetype (dedication), innate, focus pools, rituals, staves (charges); tradition, attribute, spell attack and DC with breakdowns | Done; the psychic, magus, summoner and necromancer cast (slots per level, psi cantrips and amps, the eidolon's tradition), and the witch, oracle, animist, psychic, magus, summoner and necromancer dedications and their spellcasting feats give their slots (the witch's a familiar too); witch lessons and Cantrip Expansion have their rules (engine backlog E22, E23, [ADR 0016](decisions/0016-prerequisite-pass-remaster-casters-deity-listing.md)). Legacy casters have no slots (E25) |
| Spell details: rank and cast rank, traditions, cast, range, area, targets, defense, duration, heightening, text, with the entry's attack/DC breakdowns | Done |
| Prepared casters: spellbook kept optionally (learn, remove; slots then offer the book plus listed spells, HB-2 included), slots incl. curriculum/font pools, heightening shown; cleric/druid prepare from the whole list | Done (schema 33) |
| Spontaneous casters: repertoire and signature spells in the build slots; casting spends the rank's slot | Done (existing build slots; casting UI) |
| Casting in play records which prepared spell was cast; undo; daily preparations give it back | Done (schema 32) |
| Focus pool (max 3), innate spells with daily uses, cantrips auto-heightened, rituals known | Done |
| Staff charges as a resource with Cast from the staff block; the staff chosen at daily preparations (a prepared caster may expend a slot for more charges); a spontaneous caster casts with 1 charge and a slot | Done |
| Actions list (cost glyphs, traits, modes filter, availability with reasons, frequency and uses, skill roll), stances and modes as toggles, resource counters | Done, all content driven |
| Companions and familiars | Named entries with notes (manager v2); a summoner's eidolon is listed from the build (ADR 0016); stat blocks open (engine backlog) |
| Storage locations (items and coins), moving items (part of a stack) and coins, containers on the person, Bulk only for what is carried, invested only on person, per-place worth | Done (schema 31) |
| Free Archetype slot "0 available" in `18-timeline.png` | A screenshot timing issue, not an engine bug: the e2e now waits for the options (15 dedications in 90 ms) |
| Deities with the default books: the core twenty in Player Core; an empty deity slot says why and what fixes it; homebrew deities fill it; with Divine Mysteries on too, one entry per deity (Player Core's) | Done ([ADR 0015](decisions/0015-core-deities-no-substitution-die-sizes.md), [ADR 0016](decisions/0016-prerequisite-pass-remaster-casters-deity-listing.md)) |
| Validation: an item alteration's impossible die size is reported (homebrew compile, sheet issues); the Pathbuilder import leaves a choice open rather than substituting a near match | Done (ADR 0015) |
| Feat prerequisites past Player Core: checked from a reviewed content pass; the rest pickable as "prerequisites not checked" | Done: 4,075 of 4,717 checked in full, 272 in part, 370 free text the player confirms (engine backlog E24, ADR 0016) |

### Phase 6 part 1 status (app shell and the round-2 cross-cutting items)

The owner's second round of feedback ([ux-direction.md](ux-direction.md), "Owner feedback, round 2"); decisions in [ADR 0017](decisions/0017-app-shell-autosave.md).

| Item | Status |
|---|---|
| Top bar: Characters, Campaign profiles, Settings, About & licences; the Homebrew page folded into the profile editor's **Homebrew packs** tab with the folder path and how to add a pack | Done |
| One header for every open character: a large **Build \| Play** switch, each mode in its own colour; Sheet and Notes as tabs inside Play; a Notes button that opens Notes from either mode; the campaign profile as a link next to the name; Undo / Redo, the save status, a ⋯ menu | Done (the owner's decision on modes, ADR 0017) |
| No Save or Discard anywhere: build, play, notes, profiles and settings saved as they change (debounced, atomic, flushed on close); build history at most every 5 minutes; undo covers build edits (100 steps); profile content changes with characters wait for **Check and apply…** | Done |
| Open a character at start-up (`library.json` v3, one character, card and header menus; opens in the mode last used, Play in its tab last used, Play the first time) | Done, with a migration test and e2e |
| **Random character…** in a ⋯ menu on the Characters page | Done |
| Badge text centred on its capitals (`text-box-trim`) | Done, checked at 4× zoom in dark and light; engines without text-box support keep Mantine's layout |
| Compact skills (Play's Skills tab and the Sheet): name, rank and value in fixed columns | Done |
| Help text for app concepts in one pattern (a line under the title, (i) for more) | Done: campaign profiles, books, legacy, homebrew, each optional rule, house rules, locking, the two modes and Play's tabs, manual adjustments, custom entries, notes, history, undo, tracked resources, uses, start-up, storage |
| Rules text on click for content | Done for spells, actions, builder options (already), and now items (inventory, Play's Items, the shop), conditions and the spellbook; ancestries now show their text in the builder. Class features, Strikes and the Sheet's feats and features: done in part 2. **Open:** modes and options (the toggle knows only its entry's name) |
| Build mode redesign: level timeline newest-first, grouped header strip with attributes prominent, compact checklist, remaining-choices notice, pickers from every choice | Done in part 2 (below) |

### Phase 6 part 2 status (Build mode)

The owner's round-2 Build items and their four decisions on the design brief ([ux-direction.md](ux-direction.md)); decisions in [ADR 0018](decisions/0018-build-mode-timeline-and-picker.md).

| Item | Status |
|---|---|
| Build header strip: attributes largest (key attribute and partial boosts marked, a highlight on change), then defences, then Class DC and Speed; smaller than Play's; a Sheet peek | Done |
| Level timeline as Build's main view: newest at the top, a ghost "Level N+1 – not reached" section that reaches the next level (no Level up button), lowering from the current level's ⋯ menu, older levels folded unless open, full-width sections with a category column and a grid of cells, sub-choices nested, spell slot changes summarised, class features open their rules text, a 1–20 rail | Done |
| Plan ahead: planned picks above the level, marked as a plan, checked again when reached; kept when the level is lowered | Done (the domain already read them; the view adds the counts and labels) |
| Level 1 and creation: origin cards with what each grants; one boost table for every source and level (flaws, voluntary flaws, alternate boosts); a compact sticky checklist instead of the stepper | Done |
| Remaining required choices: one line at the top of Build with links and Next; the count on Play's Build button | Done (the engine's count; prepared spells, gear and details excluded) |
| One shared picker for every choice: scope tabs, always-visible filters with tokens and Reset, search incl. rules text, fixed columns, eligible / check yourself / collapsed Not eligible with reasons, a detail pane with prerequisites met or not and follow-up choices, Choose / Clear / Cancel, keyboard | Done; open 50–95 ms, filters under 30 ms |
| "Pick anyway" overrides: always allowed, a note, stored in the file (schema 34 with a migration), flagged in Build and on the Sheet, validation informative | Done |
| Engine view model additions (slot required / category / parent / entry / override; option checks / action cost / follow-up choices / scope / text; level feature entries / slot changes; the boost table) | Done, additive, with tests |
| Content text: Strikes link their weapon; the Sheet lists feats and class features, each opening its rules text | Done |
| Rows and columns over wrapping chips | Done in Build, the picker, the boost table and the Sheet's feats and features |
| Picks under about 250 ms click to repaint | In the page (the double-click event to the cell repainted, Gnome Wizard level 1): median 153–162 ms, p90 188–202 ms (164–180 and 192–209 before the slot reads were shared). The e2e's own figure, which adds Playwright's click and polling, is median 202–229 ms, p90 254–299 ms over 8 runs (218–237 and 251–287 for the earlier code on the same machine the same day; the earlier 238–270 / 296–368 were taken on a slower day). The domain's `characterSlots` and prepared slot statuses are now read once per document and the prepared slot options cached by what they depend on: the build view in the worker went from 59–63 ms to 35–38 ms (median). What remains is the edit (about 10 ms), the build view, then React's render and layout of the page (a long task of about 50 ms). The picker opens in 50–95 ms and filters in under 30 ms |
| Follow-ups after the redesign | Done: a druid had two 1st-level feat slots (Voice of Nature's duplicate choice, removed from the pack) and every Player Core and Player Core 2 class's level 1–3 feat slots are now asserted (a fighter's 1st-level class feat slot was reported missing but could not be reproduced); the fist is named Fist and an ancestry's unarmed attacks by their own names (Claw), not after the ancestry; a cantrip prepared in one of an entry's cantrip slots is not eligible in its others ("Already prepared in another cantrip slot"; ranked spells may repeat); the creation page's checklist and summary strip are one opaque sticky block; the open-choices line is quiet (a dot, the count, links, Next ▸); a mode or option's name opens its source's rules text in Play and on the Sheet |
| **Open** | The Tauri screenshots (07, 08, 15) still show the app before Phase 6; only a prepared entry's own cantrip slots refuse a repeated cantrip (a spontaneous repertoire, a curriculum or a gift pool is not checked for it) |
