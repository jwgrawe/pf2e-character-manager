# Existing PF2e (Remaster) character builders/managers: landscape, homebrew cost, open source and self-hosting (as of Dec 2026)

Research date: 2026-12-17. Method: web search and fetch, plus GitHub code search of open-source repositories. Several primary sites (patreon.com, pathbuilder2e.com, play.google.com) returned HTTP 403 or empty pages to the fetch tool, so some pricing details are secondhand and flagged.

## Q1. Wanderer's Guide (wanderersguide.app, v2): homebrew cost, limits, Remaster, open source, self-hosting, maintenance

### Takeaway
On the hosted site, **creating homebrew is behind the Patreon "Wanderer" tier (the 2nd paid tier)**. The paywall is enforced both in the UI and server-side. Free accounts are capped at **6 characters and 1 campaign**. The entire app is **GPL-3.0 open source with an official Docker self-hosting guide**, and it is very actively maintained (commits in Dec 2026). The code has a bypass flag (`is_developer` / `is_community_paragon`) for the paid gates, so a self-hosted instance can most likely use homebrew and unlimited characters for free (inference from code). That makes Wanderer's Guide the strongest fork/self-host candidate.

### Cited Findings
- Repo `wanderers-guide/wanderers-guide`: "A character builder and digital toolbox for Pathfinder and Starfinder Second Edition", GPL-3.0, about 38 stars, 21 forks, 2,630+ commits, last updated 2026-12-13. The legacy v1 app is a separate repo, `wanderers-guide-legacy` (GPL-3.0, last updated 2025-10-06). — [GitHub repo](https://github.com/wanderers-guide/wanderers-guide); [legacy repo](https://github.com/wanderers-guide/wanderers-guide-legacy)
- The README calls it "An open-source character builder and digital toolbox for Pathfinder 2e and Starfinder 2e" and links "Self-hosting with Docker — host your own instance" and an API reference. The structure is `frontend/` (web app) plus `supabase/` (serverless API). — [README](https://github.com/wanderers-guide/wanderers-guide/blob/main/README.md)
- Tech stack, read from the source: React and TypeScript, Mantine UI, Jotai, TanStack Query, lodash, Supabase (Postgres plus Deno edge functions). Imports seen in `frontend/src/pages/homebrew/HomebrewPage.tsx` and `CharBuilderHome.tsx`. — [HomebrewPage.tsx](https://github.com/wanderers-guide/wanderers-guide/blob/main/frontend/src/pages/homebrew/HomebrewPage.tsx)
- **Homebrew paywall, UI side.** The HomebrewPage "creations" tab is gated by `hasPatreonAccess(user, 2)` with the message *"This feature is only available to Wanderer-tier patrons!"*. The "browse" tab, for subscribing to others' published homebrew, has no such gate. The page also has an "Import from Custom Pack" button, which imports Pathbuilder custom packs via `frontend/src/process/homebrew/import/pathbuilder-custom-packs.ts`. — [HomebrewPage.tsx](https://github.com/wanderers-guide/wanderers-guide/blob/main/frontend/src/pages/homebrew/HomebrewPage.tsx)
- **Homebrew paywall, server side.** `supabase/functions/create-content-source/index.ts` calls `hasPatreonAccess(user, 2, { throwOnFailure: true })` and returns "User does not have access" otherwise. Creating a homebrew content source (bundle) therefore needs the Wanderer tier or higher. — [create-content-source](https://github.com/wanderers-guide/wanderers-guide/blob/main/supabase/functions/create-content-source/index.ts)
- **How tiers map to access levels.** Order: `['ADVOCATE','WANDERER','LEGEND','GAME-MASTER']`. Level 1 is Advocate or higher, level 2 is Wanderer or higher. Levels ≤2 are also granted if `user.is_community_paragon || user.is_developer`, or through a GM's "virtual tier". — [frontend/src/utils/patreon.ts](https://github.com/wanderers-guide/wanderers-guide/blob/main/frontend/src/utils/patreon.ts)
- **Free limits.** `CHARACTER_SLOT_CAP = 6` and `CAMPAIGN_SLOT_CAP = 1`, enforced server-side in `create-character` and `create-campaign`. Exceeding either requires `hasPatreonAccess(user, 2)` (Wanderer tier). — GitHub code search on `frontend/src/constants/data.ts`, `supabase/functions/create-character/index.ts` and `supabase/functions/create-campaign/index.ts` in [wanderers-guide repo](https://github.com/wanderers-guide/wanderers-guide)
- **Other paid gates.** Advocate tier (level 1) covers uploading custom images or portraits (`upload-public-file`), custom character color, and special dice themes. — same code search, files `SelectImageModal.tsx`, `CharBuilderHome.tsx`, `DiceRoller.tsx`, `supabase/functions/upload-public-file/index.ts`
- **Game Master tier** lets a GM give players a "virtual Wanderer tier" (AccountPage text: "They will lose their virtual Wanderer tier"). — [AccountPage.tsx](https://github.com/wanderers-guide/wanderers-guide/blob/main/frontend/src/pages/AccountPage.tsx); dev docs mention the "Game master" section and say "A connected account without an entitled WG tier remains Non-Patron" — [docs/development](https://docs.wanderersguide.app/development)
- **Self-hosting.** Docker Compose sets up local Supabase equivalents. You run `./data/create-db-docker.sh`, which loads "the checked-in schema and sanitized content dump", and the app is served on :3000. The guide calls it a community-supported skeleton, not a production deployment. Patreon integration: "Compose defaults this integration to disabled". You supply your own TLS, OAuth, SMTP and backups. — [docs.wanderersguide.app/docker](https://docs.wanderersguide.app/docker)
- **Content coverage and Remaster.** The repo contains 2026 migrations for recent books, e.g. `war-of-immortals-index.sql`, `war_of_immortals_mythic_variants.sql`, Treasure Vault item operations, and Tech Core (SF2e). Content entries link to Archives of Nethys URLs. The content format uses Foundry-style `ChoiceSet` rule-element JSON inside items, plus its own "operations" system for builder choices. — GitHub code search results (`supabase/release/war-of-immortals-index.sql`, `supabase/migrations/20261002040000_treasure_vault_physical_headers.sql`, `docs/guides/operations.mdx`)
- Homebrew creation "requires knowledge of the semi-language the site uses to add content". This is a summary of an old Alpha 1.3 Patreon post, so it may reflect v1. — [patreon.com/wanderersguide (via search snippet)](https://www.patreon.com/wanderersguide)
- A user report says a Patreon subscription is needed to add homebrew. This matches the code. — [itch.io post](https://itch.io/post/6857622)
- Patreon scale (third-party estimate): about 1,983 members, about 419 paid, about $2,269/month. Started July 2020. — [patreonstats](https://patreonstats.com/creator/wanderersguide)
- Search snippet: the Patreon "membership from just $3/month". — [patreon.com/wanderersguide](https://www.patreon.com/wanderersguide). Per-tier prices are unverified (see Gaps).

### Inferences
- The user's claim holds for the hosted Wanderer's Guide: **free users cannot create homebrew**. They can probably still browse and subscribe to homebrew others have published, since the browse tab has no gate. That is unverified at runtime.
- On a **self-hosted instance**, the gates are probably moot. Patreon is disabled by default, and setting `is_developer = true` (or `is_community_paragon`) on your own user row in your own Postgres grants level ≤2 access: homebrew creation and over 6 characters. Removing the gates in a fork is also trivially legal under GPL-3.0. This comes from reading the code, not from running it.
- It is unclear whether the "sanitized content dump" contains the full official book content (Player Core etc.). If it doesn't, a self-host might start with partial data. This needs testing.
- Wanderer's Guide already imports Pathbuilder custom packs and uses Foundry-like rule JSON. So it already covers much of what the user wants (builder, multiple characters, homebrew, Remaster), and a self-hosted or forked WG is likely the fastest path.

### Gaps
- Exact Patreon tier prices (Advocate, Wanderer, Legend, Game Master). The Patreon page returned 403, and a scripted fetch attempt was blocked.
- Whether the self-hosted DB dump contains the complete official content. Not verified without running it.
- Whether "browse/subscribe to public homebrew" works for free users at runtime.

## Q2. Pathbuilder 2e (web, Android, iOS): custom content cost, free vs paid, Remaster, export

### Takeaway
The core builder is **free on web**. **Creating or using custom content (custom buffs, adding custom packs) requires the paid "Full Unlock"**, a one-time purchase per platform: iOS $6.99, and Android/Web prices are reported inconsistently at about $5–6. The unlock is bought separately per platform. It is closed source; only the issue tracker is public, on GitLab. Remastered books are supported and continuously added. So the user's claim is essentially correct for Pathbuilder, though the cost is small and one-time rather than a subscription.

### Cited Findings
- The web app shows this message: *"Unlock the full version of Pathbuilder 2e to be able to create and use custom buffs/add custom packs."* Also: "Both Player and GM must have unlocked the full app to change advanced options in GM Mode!" — [GitLab issue #917](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/917)
- A user asked where to buy the "Full Web Version". The "Login and Upgrade" window "details what the full unlock yields". — [GitLab issue #1123](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1123)
- The official site (per search snippet) says Web and Android are separate products and require individual purchases to fully unlock, and the web version is for desktop and larger tablets. — [pathbuilder2e.com](https://pathbuilder2e.com/) (returned 403 to direct fetch; seen only via search snippet)
- iOS: free with an in-app purchase "Pathbuilder 2e IOS Full Unlock: $6.99". Version notes include "Added Dark Archives Remastered" (v34, Feb 2026) and fixes for custom backgrounds and custom curriculum. — [App Store](https://apps.apple.com/us/app/pathbuilder-2e/id6740821064)
- A third-party comparison says the web app is free and the Android app is free with a one-time $5.99 unlock, described as for "advanced export features". It wrongly says there is no iOS app, so its reliability is questionable. — [ttrpgstack](https://www.ttrpgstack.com/compare/demiplane-vs-pathbuilder-2e/)
- Custom Packs were introduced in web v49: shareable files of custom items, feats, heritages and spells, later extended. Android could import packs but not create them at the time. This is an old post (about 2022). — [Patreon post](https://www.patreon.com/posts/pathbuilder-2e-68465817)
- A later Patreon post (about 2024) mentioned "phase 2" of the remaining "locked paid content (custom stuff, pets etc)". — [Redrazors Patreon (search snippet)](https://www.patreon.com/posts/update-103794059)
- Creators note Pathbuilder custom effects "aren't super flexible". — [Necromancer pack post](https://www.patreon.com/posts/necromancer-pf2e-117726214)
- There is a third-party market for Pathbuilder custom-pack JSON files, both free and paid (e.g. $0 Burgundia pack; $6.99–$24.99 itch packs). Packs are imported via Menu > Custom Pack > Import. — [Burgundia pack](https://www.gamepointworlds.com/product-page/burgundia-pathbuilder-custom-pack-1-2); [itch example](https://eldritch-osiris-games.itch.io/pathbuilder-secrets-of-the-arcane); a GitHub repo of homebrew pack files exists: `OfflineEnigma/Enigma-Homebrew-Pathbuilder-Files` (GitHub search)
- Export and integration: Foundry import modules exist. `MrPrimate/pathmuncher` ("Munch Pathfinder 2e characters into Foundry from Pathbuilder", 37★, updated Nov 2026) and `Doctor-Unspeakable/foundry-pathbuilder2e-import` (by the Pathbuilder dev, updated Jun 2026). Both use Pathbuilder's JSON export. — GitHub search; [pathmuncher](https://github.com/MrPrimate/pathmuncher)
- Pathbuilder also exports a PDF character sheet. — [App Store](https://apps.apple.com/us/app/pathbuilder-2e/id6740821064)

### Inferences
- The JSON export format, the Foundry importers and Wanderer's Guide's importer make the Pathbuilder custom-pack JSON a de facto interchange format worth supporting in any new tool.
- The paywall is a one-time ~$5–7 per platform, which is cheap. The user's objection may be to paying at all, or to the custom pack system's limited expressiveness.

### Gaps
- Exact current price of the Web full unlock and the Android unlock. The official page was not fetchable, and sources conflict ($4.99/$5.99).
- Whether *importing* (rather than creating) custom packs on web is free. Issue #917's wording ("add custom packs") suggests it is not.
- Character count limits. None found.

## Q3. Pathfinder Nexus / Demiplane (official Paizo partner)

### Takeaway
Per-book purchase model. Some sources mention subscriptions, but that is unclear for PF2e. Homebrew is in **beta** and its availability and pricing for PF2e are unconfirmed. It is not open source and not self-hostable. Content is official and licensed, but every book must be bought on the platform.

### Cited Findings
- Books are purchased individually per sourcebook, with a Paizo account link discount for owned PDFs. "Digital items are not returnable or refundable". Deleting your account removes access. These are FAQ statements from 2021 (early access). — [Demiplane FAQ](https://forums.demiplane.com/t/pathfinder-nexus-frequently-asked-questions/28)
- A forum user estimated the full PF2e library at over $1,000. The Standalone Adventures Bundle lists at $562.81 (discounted to $478.39). — [FAQ #186](https://forums.demiplane.com/t/pathfinder-nexus-frequently-asked-questions/28/186); [bundle](https://app.demiplane.com/nexus/pathfinder2e/sources/standalone-adventures-bundle)
- Demiplane's homebrew page (per search snippet) says homebrew is in beta, not yet on every Nexus, and lists PF2e among the supported games. Direct fetch returned only a loading spinner. — [app.demiplane.com/homebrew](https://app.demiplane.com/homebrew)
- Older staff forum posts say homebrew was "in development" with no ETA. — [forum thread](https://forums.demiplane.com/t/adding-custome-homebrew-content/5672)
- A third-party comparison says there is a free account with per-game subscriptions from $3.99/mo or a Nexus Membership, web only. This was not confirmed for PF2e. — [ttrpgstack](https://www.ttrpgstack.com/compare/demiplane-vs-pathbuilder-2e/)
- Demiplane merged with Roll20. A forum user notes that "piecemeal purchasing" plans predate the merger. — [FAQ #177](https://forums.demiplane.com/t/pathfinder-nexus-frequently-asked-questions/28/177); [Wikipedia: Demiplane](https://en.wikipedia.org/wiki/Demiplane_(company))

### Inferences
- Even if the homebrew beta is free, the base content (Player Core etc.) costs money per book in the builder. So Demiplane does not satisfy "free".

### Gaps
- Current homebrew beta scope, pricing and whether PF2e homebrew is live. The page is JS-rendered and wasn't readable.
- Export formats (JSON or Foundry).

## Q4. Hero Lab Online (Lone Wolf Development)

### Takeaway
Paid twice over: a server subscription plus per-book data packages. Homebrew support is weak, with **no editor for Online** (only "adjustments" and text-box custom feats). Remaster bundles are sold. Closed source.

### Cited Findings
- Subscription is "roughly $2 a month ($24.99 a year)". Game content is bought separately. If payment lapses, character creation and upgrades stop. — [Hero Lab Online FAQ](https://www.wolflair.com/hero-lab-online-faq/)
- A Lone Wolf forum reply says there is "no editor for Online, and there is no current plan to implement one". Adjustments are the only way to add or change content. Custom feats are possible as text-box entries. — [Wolflair forums](https://forums.wolflair.com/threads/support-for-homebrew-content.69084/)
- Remaster data is sold: a "Pathfinder Remastered Core Bundle", and individual books like the Gamemastery Guide PF2. — [Lone Wolf store](https://www.lonewolfdevel.com/Products/Details?sku_code=HLP2-PZZ004&product=HL&hl_flavor=Online)
- Users on the Paizo forums complained about pricing (e.g. Core Rulebook $35) and the 6-month licence renewal. This is an older thread (about 2022). — [Paizo forums](https://paizo.com/threads/rzs42p53)

### Gaps
- Current 2026 prices and any changes to custom content.

## Q5. Foundry VTT + pf2e system as a builder/manager

### Takeaway
Foundry costs **$50 one-time**, is self-hostable, and the pf2e system is **free and Apache-2.0** with ~100 compendium packs. It is the most complete machine-readable PF2e ruleset in existence, with full mechanical automation via **Rule Elements**. Homebrew there is free and unlimited: you create items with Rule Elements. It works as a character manager, but it is a VTT with a heavier UX. Its data repo is the de facto source for other open-source builders.

### Cited Findings
- Foundry licence: $50 USD, a "perpetual license" with all future updates. You download it and host the server yourself. — [foundryvtt.com/purchase](https://foundryvtt.com/purchase/)
- pf2e system: "All HTML, CSS and Javascript ... licensed under the Apache License v2". Game mechanics are under OGL 1.0a, and Paizo content is used under a partnership agreement between Paizo and Foundry Gaming LLC. The system is bound by Foundry's "Limited License Agreement for module development". — [pf2e README](https://github.com/foundryvtt/pf2e/blob/v14-dev/README.md)
- Current `system.pf2e.json`: version 8.7.2, compatibility Foundry v14 (minimum 14.371), 100 compendium packs. The repo also ships SF2e. The repo has about 660★, about 33.5k commits and was pushed 2026-12-17. — [system.pf2e.json](https://github.com/foundryvtt/pf2e/blob/v14-dev/system.pf2e.json); GitHub search
- Other open-source builders reuse its data. Hearthbook says its game data comes from the Foundry VTT system under the ORC License. pf2e-mcp uses the "community-maintained foundryvtt/pf2e data". — [Hearthbook](https://github.com/Hrovatic/Hearthbook); [pf2e-mcp](https://github.com/rjenks/pf2e-mcp)
- A Foundry module "Wayfinder — PF2E Character Builder" (created about May 2026) adds a builder UI inside Foundry. — [foundrymods](https://foundrymods.com/modules/wayfinder-pf2e)
- Character-building helper `roileaf/pf2e-leveler` (14★, updated Nov 2026); mobile sheet modules `OmegaRogue/pf2e-mobile-sheet` and `Silvestrae/ve-mobile`. — GitHub search results

### Inferences
- Rule Elements (FlatModifier, ChoiceSet, GrantItem, etc.) are the most mature formal schema for PF2e mechanics. Wanderer's Guide already borrows `ChoiceSet`. A new tool could consume the pf2e packs JSON directly.
- The Foundry module licence restricts using the system *inside* Foundry. The pf2e repo's own code is Apache-2.0, and its data is Paizo content under OGL/ORC/Community Use. Reusing that data outside Foundry is what Hearthbook and pf2e-mcp do, but the licensing should be checked by the data/licensing researcher.

### Gaps
- I did not verify that Foundry PF2e has a dedicated in-system character builder (ABC choice flow) in v8.x. The usual workflow is dragging items from compendia. Remaster coverage is implied by the version and data but was not explicitly checked here.

## Q6. Others: Roll20, Fantasy Grounds, Pf2eTools, Obsidian, and new 2025–2026 open-source entrants

### Takeaway
Roll20's Remaster sheet is still in "community preview" with planned custom-modifier and condition features, but it is no builder. None of the others is a mature, free, homebrew-capable builder. Several small open-source Remaster builders appeared in late 2026 (Hearthbook, Waymark, pf2e-mcp, Runehall, Character Forge), all at 0–5 stars and early-stage. Obsidian tooling covers reference, not character calculation.

### Cited Findings
- Roll20: the "Pathfinder Second Edition Remaster by Roll20" sheet is in community preview on the new Beacon SDK and not at parity with the older sheet. Planned features include custom modifiers and toggleable custom conditions for homebrew bonuses. — [Roll20 blog](https://blog.roll20.net/posts/pathfinder-second-edition-remaster-announcing-the-community-preview-and-beacon/); [Roll20 forum](https://app.roll20.net/forum/post/11755102/community-preview-pathfinder-second-edition-remaster-by-roll20)
- An alternative open Roll20 sheet exists: `criticalham/roll20_pf2e_unchained_sheet`. — [GitHub](https://github.com/criticalham/roll20_pf2e_unchained_sheet)
- Pf2eTools (MIT, 142★, updated Dec 2026) is a 5etools-style reference site. `Pf2ools/pf2ools-data` (MIT, updated Nov 2026) is a PF2e data repo. — GitHub search; [Pf2eTools](https://github.com/Pf2eToolsOrg/Pf2eTools)
- Obsidian: `ebullient/ttrpg-convert-cli` (387★) converts 5etools/pf2etools JSON to Obsidian markdown. `Obsidian-TTRPG-Community/Pathfinder-2E-SRD-Markdown` (80★) holds SRD content in Markdown. `pixley/pf2e-statblock-for-obsidian` (23★) renders statblocks. `MostTornBrain/pf2e-md-exporter` exports Foundry PF2e content to Markdown. — GitHub search; [ttrpg-convert-cli](https://github.com/ebullient/ttrpg-convert-cli)
- Curated list: [skaldarnar/awesome-pf2e](https://github.com/skaldarnar/awesome-pf2e)
- New open-source entrants (late 2026):
  - `Hrovatic/Hearthbook`, "Pathbuilder inspired character builder" (created 2026-11-30, 0★). JSON/PDF export, with Foundry data under ORC. — [GitHub](https://github.com/Hrovatic/Hearthbook)
  - `rjenks/pf2e-mcp`, an MCP server for building Remastered characters with an AI (Apache-2.0, created 2026-08, 5★). — [GitHub](https://github.com/rjenks/pf2e-mcp)
  - `Muircat/waymark`, a level-1 guided builder in the browser with optional sync. — [GitHub](https://github.com/Muircat/waymark)
  - `ASchaeffer15/pathfinder_character_creator`, a Remaster builder with AI co-pilot (created 2026-09). — [GitHub](https://github.com/ASchaeffer15/pathfinder_character_creator)
  - `jaymoh2010-max/runehall`, "Local-first Pathfinder 2e character builder and virtual table" (created 2026-11). — GitHub search
  - `TehRiehlDeal/teh-riehl-character-builder` (Apache-2.0, updated 2026-01). — GitHub search
- Paid or alternative: "Heroic Build", a Remaster form-fillable PDF builder (€7.50+). — [gumroad](https://lootingllama.gumroad.com/l/heroic-build)

### Gaps
- Fantasy Grounds PF2e (ruleset, Remaster status, custom content): no usable sources found.
- "PathCompanion" and "PF2 Easy Tool": nothing found as PF2e character managers. PF2Easy exists (`arthurvanpassel/pf2easy-spell-cards`), but I did not research its builder. Reddit threads were not surfaced by the search tool.

## Q7. Which tools offer free homebrew plus good mechanics calculation, and what are the gaps?

### Takeaway
**No hosted tool offers free homebrew creation with good automation.** Wanderer's Guide gates it behind the Wanderer tier. Pathbuilder gates it behind the Full Unlock (one-time ~$5–7). Hero Lab has no editor and charges a subscription plus books. Demiplane charges per book and its homebrew is in beta. The free routes are: **(a) self-host or fork Wanderer's Guide** (GPL-3.0, Docker guide, gates bypassable); **(b) Foundry VTT + pf2e** ($50 one-time, free and unlimited homebrew via Rule Elements, best automation, VTT-heavy UX); **(c) build on the foundryvtt/pf2e data** like the new small projects.

### Cited Findings
- Wanderer's Guide homebrew creation needs `hasPatreonAccess(user, 2)` (Wanderer tier). — [create-content-source](https://github.com/wanderers-guide/wanderers-guide/blob/main/supabase/functions/create-content-source/index.ts)
- Pathbuilder: "Unlock the full version ... to be able to create and use custom buffs/add custom packs." — [GitLab #917](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/917)
- Hero Lab Online: "no editor for Online". — [Wolflair forums](https://forums.wolflair.com/threads/support-for-homebrew-content.69084/)
- Foundry: $50 perpetual and self-hosted; pf2e system Apache-2.0. — [Foundry purchase](https://foundryvtt.com/purchase/); [pf2e README](https://github.com/foundryvtt/pf2e/blob/v14-dev/README.md)
- Wanderer's Guide self-hosting guide with Patreon disabled by default. — [WG Docker docs](https://docs.wanderersguide.app/docker)

### Inferences
- Recommended options to evaluate, in order:
  1. Run a self-hosted Wanderer's Guide via Docker, which gives near-zero development cost. Check that the content dump includes Remaster books, and set the `is_developer` flag on your own account.
  2. Fork Wanderer's Guide if customisation or Obsidian integration is needed. GPL-3.0 obliges you to keep the fork open source if you distribute it; private personal use is fine.
  3. Build new on foundryvtt/pf2e pack data plus Rule Elements semantics, if a lighter local-first app is wanted.
- Interop formats worth supporting: the Pathbuilder JSON export and custom-pack JSON (already importable by WG and Foundry modules), and Foundry item JSON with Rule Elements.

### Gaps
- None of the self-host or bypass conclusions were validated by actually running the software.
- I did not review Reddit sentiment (2024–2026) comparing these tools, because the search tool did not surface Reddit threads.
