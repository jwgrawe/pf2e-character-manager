# Licensing framework for a free PF2e fan tool + Remaster changes affecting a character builder's data model

_Research date: 2026-12-17. Not legal advice. Note: paizo.com HTML pages returned HTTP 403 to the fetch tool, so Paizo web-page content below comes from search-result snippets or from Paizo PDFs at downloads.paizo.com (which were fetched and text-extracted directly: the ORC License PDF and the Community Use Policy PDF dated Aug 22, 2024)._

## Q1. ORC License: what it covers, Reserved Material, attribution, and how Paizo applies it to Remaster books

### Takeaway
The ORC License is a perpetual, irrevocable, royalty-free license covering only game *mechanics* ("Licensed Material"); proper nouns, setting, characters, art and trade dress are "Reserved Material" and are NOT licensed unless a publisher expressly designates them. Remaster books (Player Core etc.) ship under ORC with proper nouns (deities, locations, characters…) reserved, so a tool may redistribute remaster rules text/mechanics under ORC if it includes the four required notices, but Golarion names need a separate permission (Community Use Policy).

### Cited Findings
- Licensed Material = "those expressions reasonably necessary to convey functional ideas and methods of operation of a game…", explicitly including "Creation and play of player and non-player characters (such as statistics, attributes, statblocks, traits, classes, … proficiencies, abilities, spells, skills, actions, reactions, … and equipment)", plus conditions, items, spell effects, and "creating or filling in character sheets". — [ORC License FINAL (PDF)](https://downloads.paizo.com/ORC_LicenseFINAL.pdf)
- Reserved Material = "trademarks, trade dress, and creative expressions that are not essential to … the ideas or methods of operation of a game system, including works of visual art, music … characters, character organizations, dialogue, settings, locations, worlds, plots, or storylines, including proper nouns and the adjectives, names, and titles derived from proper nouns." Licensed Material "is intended to exclude Reserved Material" unless expressly designated. — [ORC License FINAL (PDF)](https://downloads.paizo.com/ORC_LicenseFINAL.pdf)
- Grant: "worldwide, royalty-free, non-sublicensable, non-exclusive, irrevocable license … in all media and formats whether now known or hereafter created" (so software/apps/JSON are fine). Includes Sui Generis Database Rights: right to "extract, reuse, reproduce, and Use all or a substantial portion of the contents of the database". — [ORC License FINAL (PDF)](https://downloads.paizo.com/ORC_LicenseFINAL.pdf)
- Share-alike: you must grant every recipient of your Adapted Licensed Material the same ORC rights; "You may not offer or impose any additional or different terms or conditions on the Licensed Material". — [ORC License FINAL (PDF)](https://downloads.paizo.com/ORC_LicenseFINAL.pdf)
- No endorsement: the license grants no permission "to assert or imply that You are … connected with, or sponsored, endorsed, or granted official status by, the Licensor". — [ORC License FINAL (PDF)](https://downloads.paizo.com/ORC_LicenseFINAL.pdf)
- Required Notice (condition of the grant, "in a reasonable manner based on the medium"): (a) ORC Notice: "This product is licensed under the ORC License located at the Library of Congress at TX 9-307-067 and available online at various locations. All warranties are disclaimed as set forth therein."; (b) Attribution Notice identifying each Licensor/creator incl. all upstream licensors, plus how you wish to be credited; (c) Reserved Material Notice identifying your own Reserved Material, if any; (d) Expressly Designated Licensed Material statement. A sample notice format is given (Attribution: "[Title of Work], [Copyright Notice], [Author Credit Information]"). — [ORC License FINAL (PDF)](https://downloads.paizo.com/ORC_LicenseFINAL.pdf)
- Termination only for breach, with automatic reinstatement if cured within 60 days of discovery; license "may not be amended, superseded, modified, updated, repealed, revoked, or deauthorized." Registered by Azora Law PLLC with the US Copyright Office; an "AxE" (answers & explanations) document is filed with it. — [ORC License FINAL (PDF)](https://downloads.paizo.com/ORC_LicenseFINAL.pdf); [Azora Law ORC page](https://www.azoralaw.com/orclicense)
- Paizo's ORC page states the license is registered at the Library of Congress under TX 9-307-067 and that proper nouns and trademarks are not licensed under ORC (via search snippet). — [Paizo ORC License page](https://paizo.com/orclicense)
- Paizo product notices pair the ORC Notice with: "Reserved Material elements in this product include all elements designated as Reserved Material under the ORC License", typically followed by an explicit list including proper nouns (characters, deities, locations, etc.) (via search snippet of a Paizo player's guide PDF). — [Myth-Speaker Player's Guide (PDF)](https://downloads.paizo.com/Myth-Speaker_Players-Guide.pdf)
- Final ORC released June 29, 2023; the license is system-agnostic and not owned by Paizo (reported as effectively in the public domain / held via Azora Law). — [PC Gamer](https://www.pcgamer.com/the-creators-of-pathfinder-have-released-their-own-version-of-dandds-controversial-ogland-it-could-have-a-huge-impact-on-all-tabletop-rpgs); [Goonhammer](https://goonhammer.com/pathfinder-second-edition-remastered-orcs-and-elves)
- Paizo said the Remaster "completed the 18-month task of divesting our core game from the OGL". — [Paizo blog: New and Revised Licenses (via search snippet)](https://paizo.com/community/blog/v5748dyo6vh12)
- Third-party fan sites replicate this model: Pathfinder2e.org lists "names of characters, deities, places, organizations, and other proper nouns" as Reserved Material. — [Pathfinder2e.org Licenses](https://pathfinder2e.org/licenses.html)

### Inferences
- Remaster rules text (feats, spells, class features, items, ancestry mechanics) can be bundled and redistributed in an open-source app under ORC, provided the four notices are present (e.g., in an About/Licenses screen and a LICENSE-CONTENT file) and attribution to each Paizo source book (title, copyright line, authors) is included.
- Proper nouns are the main friction: deity names (needed for cleric/champion), Golarion-specific ancestry names, region-based backgrounds, named spells (e.g., spells named after characters), and lore blurbs. These are Reserved, so they need the Community Use Policy (Q3) or must be stripped/renamed.
- The ORC share-alike clause means the *data* (Adapted Licensed Material) bundled with the app must itself be offered under ORC; app *code* can still use a separate license (MIT/Apache/GPL), as Foundry pf2e does.
- Users' homebrew content created inside the app is the user's own; if users share homebrew derived from Paizo mechanics, ORC would apply to it — the app could include a default ORC notice template for homebrew exports.

### Gaps
- Could not read the actual Player Core / Player Core 2 ORC notice pages (Paizo HTML 403; books are paid). The exact list of reserved terms in each Remaster book is unverified; check the book's back-matter or Archives of Nethys source pages.
- Could not read the ORC AxE document content.

## Q2. OGL 1.0a status for legacy PF2e content; can a new project still use it?

### Takeaway
Legacy PF2e books (Core Rulebook, APG, Secrets of Magic, etc.) were published under OGL 1.0a, and those grants were never revoked (WotC backed down in 2023; Paizo stated OGL 1.0a cannot be deauthorized). A new project can still use legacy content under OGL 1.0a, respecting its Product Identity (PI) declarations, but Paizo itself no longer publishes new OGL content and Infinite stopped accepting new OGL content on Sept 1, 2024.

### Cited Findings
- Paizo: "Paizo does not believe that the OGL 1.0a can be 'deauthorized,' ever. While we are prepared to argue that point in a court of law if need be" (2023 statement; via search snippet). — [GameRevolution summary](https://www.gamerevolution.com/?p=932392); [Paizo blog via search](https://paizo.com/community/blog/v5748dyo6vh12)
- Paizo printed products without any license during ORC finalization and noted OGL 1.0a would still appear in some products for a while. — [Paizo blog (search snippet)](https://paizo.com/community/blog/v5748dyo6vh12)
- New OGL content on Pathfinder/Starfinder Infinite ceased Sept 1, 2024. — [Paizo blog: New and Revised Licenses (search snippet)](https://paizo.com/community/blog/v5748dyo6vh12)
- The legacy PF2e OGL Section 1(e) declaration designated "all character and place names and descriptions, all artwork and images, power points, and hero points as Product Identity" (quoted in a forum post; secondary). — [EN World post](https://www.enworld.org/goto/post?id=9038945)
- A Paizo staff forum reply (not license text) indicated derivative projects may refer to Paizo's OGL-era proper names and provide replacement Remastered/ORC rules. — [Paizo forums via search snippet](https://paizo.com/community/blog/v5748dyo6vh12&page=3)
- Foundry pf2e README (still) states game system information and mechanics are "licensed under the Open Game License (OPEN GAME LICENSE Version 1.0a)" and does not mention ORC. — [foundryvtt/pf2e README](https://raw.githubusercontent.com/foundryvtt/pf2e/master/README.md)
- Archives of Nethys' license page reproduces the full OGL 1.0a with Section 15 copyright notices for many Paizo titles; no ORC text was visible in the fetched page. — [AoN Licenses](https://2e.aonprd.com/Licenses.aspx)

### Inferences
- A tool that includes BOTH legacy and remaster content will need both an OGL 1.0a notice (full license text + Section 15 copyright list for each legacy book used) and an ORC notice. That's what mixed-content projects effectively do.
- OGL 1.0a forbids using Product Identity; legacy PF2e declared names/descriptions as PI, so legacy proper nouns, like remaster ones, need the Community Use Policy.
- Risk assessment: legal risk for OGL 1.0a legacy content is low in practice (WotC reverted, Paizo/AoN/Foundry still distribute it), but ORC is the cleaner long-term basis; an app could treat legacy content as an optional pack.

### Gaps
- Did not retrieve WotC's primary 2023 statement leaving OGL 1.0a in place (and releasing SRD 5.1 under CC-BY); not directly relevant to Paizo content but supports the "OGL 1.0a still usable" conclusion.
- AoN's ORC notice location (if any) could not be found in the fetched page; the page was truncated/partially parsed.

## Q3. Paizo Community Use Policy (CUP) and Fan Content Policy (FCP): what they allow for a non-commercial fan tool

### Takeaway
The CUP (last updated Aug 22, 2024, reinstated after a brief 2024 replacement) explicitly covers software, requires the tool to be free (donations/Patreon and ads allowed, no paywall), unofficial, and to carry an exact notice; it lets you "descriptively reference" proper names (deities, places, characters) but does NOT grant use of rulebook art or trade dress. The newer Fan Content Policy explicitly excludes character builders and rules databases, so a builder should rely on CUP + ORC/OGL, not the FCP.

### Cited Findings
- CUP scope: "It applies to Twitch and YouTube videos, adventures, websites, podcasts, software, and other extensions of Paizo products." Last updated August 22, 2024. — [Paizo Community Use Policy (PDF)](https://downloads.paizo.com/CommunityUsePolicy.pdf)
- Requirement 1: "Your project must be free… accessible by everyone for free"; no paywalls, no forced email signups/surveys; "You are allowed to accept donations on platforms like Patreon and to generate advertising revenue via YouTube, Twitch, and web ads"; paid sponsorship allowed if identified. — [CUP PDF](https://downloads.paizo.com/CommunityUsePolicy.pdf)
- Requirement 2: must be unofficial; "You must reproduce Paizo's copyright and trademark notices from all Paizo Material that you use". Requirement 4: may not use Paizo trade dress ("you may not make your material look like ours"); no adult content. Requirement 6: commercial use beyond what is allowed auto-terminates rights. — [CUP PDF](https://downloads.paizo.com/CommunityUsePolicy.pdf)
- Required notice text (verbatim): "[This website, product name, …] uses trademarks and/or copyrights owned by Paizo Inc., used under Paizo's Community Use Policy (paizo.com/licenses/communityuse). We are expressly prohibited from charging you to use or access this content. [This website, product name, …] is not published, endorsed, or specifically approved by Paizo. For more information about Paizo Inc. and Paizo products, visit paizo.com." Must also reproduce author/artist credits and include up-to-date contact info. — [CUP PDF](https://downloads.paizo.com/CommunityUsePolicy.pdf)
- Permissions: Community Use Package logos/icons (unaltered) and product cover images; product descriptions; text/art from the Paizo Blog/Web Fiction (not fiction excerpts, not blog photos); "You may not use artwork, including maps, that have not been published in the blog or released in the Community Use Package"; "You may descriptively reference trademarks, proper names (characters, deities, artifacts, places, etc.), locations, dialogs, plots, storylines, language, and incidents based on Paizo Material." — [CUP PDF](https://downloads.paizo.com/CommunityUsePolicy.pdf)
- Paizo reserves the right to deny IP use "at any time for any reason"; user must indemnify Paizo; Paizo may amend/terminate the policy at any time; permissions are personal/non-transferable. — [CUP PDF](https://downloads.paizo.com/CommunityUsePolicy.pdf)
- 2024 history: Paizo terminated the CUP and replaced it with a Fan Content Policy, then called this "an error" and reinstated the CUP; the FCP "exists alongside the Community Use Policy". — [Paizo blog: Updates on the Community Use Policy and Fan Content Policy (search snippet)](https://paizo.com/community/blog/v5748dyo6w469)
- FCP allows some monetization (selling self-made merchandise directly) but a fan product can't be "an RPG or other game product (adventure module, sourcebook, character builder, rules database, video game, board game, etc.)"; such projects are pointed to ORC/OGL, Compatibility License, or Infinite. — [Paizo Fan Content Policy (search snippet)](https://paizo.com/licenses/fancontent); [FCP FAQ (search snippet)](https://paizo.com/licenses/fancontent/faq)
- Archives of Nethys displays the CUP notice: "used under Paizo's Community Use Policy… We are expressly prohibited from charging you to use or access this content… not published, endorsed, or specifically approved by Paizo." — [AoN Licenses](https://2e.aonprd.com/Licenses.aspx)
- Foundry pf2e README: the system "uses trademarks and/or copyrights owned by Paizo Inc., which are used with permission" (partnership with Foundry Gaming LLC) and notes "much of what this system includes is covered under Paizo's Community Use Policy". — [foundryvtt/pf2e README](https://raw.githubusercontent.com/foundryvtt/pf2e/master/README.md)

### Inferences
- The CUP itself does not grant rights to reproduce rulebook rules text or rulebook art; rules text comes from ORC/OGL. CUP is the layer that permits proper names (deities, locations, Golarion lore references). The standard fan-tool pattern is "ORC (+OGL for legacy) for mechanics + CUP for names".
- Rulebook illustrations (class/ancestry art) must not be bundled; only Community Use Package assets and product covers are allowed. Foundry pf2e's art is under its own separate arrangement (see Q5) and must not be copied.
- Avoid mimicking Paizo's trade dress (e.g., the official character sheet look, Paizo fonts/layout).
- A free app with optional donations is within the CUP; charging for features (even homebrew) would take the project outside it.

### Gaps
- The exact current text of the Fan Content Policy and the CUP FAQ (paizo.com, HTTP 403) could not be read directly; FCP statements come from search snippets.
- No primary source found specifically addressing mobile app-store distribution under the CUP (free app-store listing appears consistent with "free", but unconfirmed).

## Q4. Which content is NOT open, and how Foundry pf2e / Pathbuilder / Wanderer's Guide / AoN handle it

### Takeaway
Not open: proper nouns (Golarion, deities, nations, organizations, named NPCs), setting/lore text, artwork, logos/trade dress, and adventure-path plot content. AoN and Foundry pf2e operate with explicit Paizo partnership/permission on top of OGL/CUP; independent tools (Wanderer's Guide etc.) rely on OGL/ORC + CUP.

### Cited Findings
- ORC Reserved Material includes settings, locations, worlds, plots, characters, "proper nouns and the adjectives, names, and titles derived from proper nouns", and visual art. — [ORC License FINAL (PDF)](https://downloads.paizo.com/ORC_LicenseFINAL.pdf)
- Paizo product ORC notices reserve proper nouns "(characters, deities, locations, etc.…)" (search snippet). — [Paizo Myth-Speaker Player's Guide (PDF)](https://downloads.paizo.com/Myth-Speaker_Players-Guide.pdf); [Pathfinder2e.org Licenses](https://pathfinder2e.org/licenses.html)
- Paizo's FAQ (via Goonhammer summary) says Infinite content is under Paizo's Infinite license, and Infinite creators are prohibited from releasing their Infinite content as ORC Licensed Material. — [Goonhammer](https://www.goonhammer.com/pathfinder-second-edition-remastered-orcs-and-elves); [Paizo: Pathfinder Infinite and the ORC License](https://paizo.com/community/blog/v5748dyo6sig4)
- Foundry pf2e: code (HTML/CSS/JS) Apache 2.0; mechanics under OGL 1.0a; Paizo trademarks/copyrights "used with permission" via Foundry partnership; much covered by CUP; art license info "is included in the ./packs/ folder"; system licensed under Foundry's "Limited License Agreement for module development". — [foundryvtt/pf2e README](https://raw.githubusercontent.com/foundryvtt/pf2e/master/README.md)
- Foundry pf2e LICENSE file contains only Apache 2.0 ("Copyright 2019 Hooking"), with no separate content license. — [foundryvtt/pf2e LICENSE](https://raw.githubusercontent.com/foundryvtt/pf2e/master/LICENSE)
- Archives of Nethys: uses CUP notice and full OGL 1.0a with Section 15 list; states it is "not published, endorsed, or specifically approved by Paizo" (in CUP boilerplate). — [AoN Licenses](https://2e.aonprd.com/Licenses.aspx)
- Wanderer's Guide repository is GPL-3.0 (code); the repo page itself makes no statement about Paizo/ORC/CUP. — [wanderers-guide GitHub](https://github.com/wanderers-guide/wanderers-guide)

### Inferences
- Note the tension: AoN's site boilerplate says "not… endorsed", but AoN is widely known as Paizo's official rules partner (could not verify partnership terms here). The *partnership* rights that Foundry and AoN hold are not transferable to third parties; a fork only inherits what the open licenses grant (Apache code + OGL/ORC mechanics + CUP for names).
- Wanderer's Guide being GPL-3.0 open source with homebrew support shows a free open-source builder with bundled PF2e data is a tolerated, existing pattern.

### Gaps
- Pathbuilder 2e's licensing arrangement (believed to have a Paizo license and offering paid features) could not be verified in this research round.
- Exact AoN/Paizo partnership terms and Foundry–Paizo license terms are not public in the sources fetched.
- Could not inspect `./packs/` art license files in the Foundry repo (GitHub API access to that repo not available in this session).

## Q5. Foundry pf2e repo: code vs content license; can its JSON data be reused in another app?

### Takeaway
The repo's code is Apache 2.0, and its game-mechanic text is offered under OGL (and, for remaster content, presumably ORC), so reusing the JSON compendium data in another app is broadly permitted for the *mechanics*, but not for art, and Paizo proper names ride on Foundry's partnership/CUP — a reuser must apply its own CUP compliance. The Foundry-specific "rule elements" automation JSON is contributor-authored structure, most plausibly covered by the repo's Apache license, but that is not explicitly stated.

### Cited Findings
- "All HTML, CSS and Javascript in this project is licensed under the Apache License v2." Mechanics under OGL 1.0a; Paizo IP "used with permission"; art license info in ./packs/. — [foundryvtt/pf2e README](https://raw.githubusercontent.com/foundryvtt/pf2e/master/README.md)
- Apache 2.0 allows reproduction and distribution, requiring a copy of the license to be given to recipients. — [foundryvtt/pf2e LICENSE](https://raw.githubusercontent.com/foundryvtt/pf2e/master/LICENSE)
- ORC grants database extraction rights ("extract, reuse, reproduce, and Use all or a substantial portion of the contents of the database"). — [ORC License FINAL (PDF)](https://downloads.paizo.com/ORC_LicenseFINAL.pdf)
- Foundry pf2e moved fully to remaster rules in v5.9.0; legacy content lives in a separate "PF2e Legacy Content" module. — [foundryvtt/pf2e wiki: Remaster Changes](https://github.com/foundryvtt/pf2e/wiki/Remaster-Changes)

### Inferences
- Scenarios: (1) **Purely personal private app**: practically no licensing exposure; copying Foundry pf2e JSON locally for personal use is fine under Apache/OGL/ORC and is non-distribution. (2) **Free open-source app on GitHub with bundled data**: permissible if you (a) keep Apache 2.0 notice for any code/data copied from Foundry pf2e, (b) include OGL 1.0a text + Section 15 for legacy content and the ORC Notice/Attribution/Reserved Material statements for remaster content, (c) include the CUP notice for proper names, (d) exclude Foundry/Paizo art (image paths in JSON should be stripped), (e) keep it free. (3) **Downloading Foundry pf2e data at runtime**: legally similar but reduces what *you* redistribute (the user fetches from the upstream repo), making attribution/compliance burden lighter and keeping data current; the app should still display the notices because it displays the content. Technical risk: upstream JSON schema changes without notice.
- The README's only explicit Apache coverage is "HTML, CSS and Javascript"; JSON compendium data and rule-element structures aren't named explicitly. The repo-level LICENSE (Apache 2.0) without a separate content license supports treating non-Paizo contributions as Apache; Paizo-derived text falls under OGL/ORC. Contacting maintainers for confirmation would be prudent before large-scale reuse.

### Gaps
- Could not verify whether Foundry pf2e has updated its README/notices to reference ORC for remaster compendia (README fetched mentions only OGL).
- Not verified whether the data contributors' JSON authoring is under a CLA.

## Q6. Remaster rules/structure changes a character builder must model

### Takeaway
Major structural changes: ability scores removed in favor of attribute modifiers (with "partial boost" at +4 or higher); alignment removed (replaced by edicts/anathema and holy/unholy traits/sanctification); spell schools removed (illusion kept as trait) and spell levels → spell ranks; components replaced by concentrate/manipulate traits; focus pool/refocus rules changed; ancestries reorganized (nephilim, aiuvarin, dromaar as versatile heritages); many renames (spells, feats, languages, items, damage types, conditions). Classes were remastered in two waves: Player Core (bard, cleric, druid, fighter, ranger, rogue, witch, wizard) and Player Core 2 (alchemist, barbarian, champion, investigator, monk, oracle, sorcerer, swashbuckler).

### Cited Findings
**Attributes**
- Attribute modifiers replace ability scores; "Pathfinder will no longer refer to ability scores at all". — [Wargamer](https://www.wargamer.com/pathfinder/remaster-changes); [RPGBot Transition Guide](https://rpgbot.net/p2/remaster-transition-guide/)
- Partial boost rule (Remaster Core Preview text): "An attribute boost normally increases an attribute modifier's value by 1. However, if the attribute modifier … is already +4 or higher, instead mark 'partial boost'… If the attribute already has a partial boost invested in it, increase the modifier by 1 and uncheck the box." — [Paizo forums (quoting preview), search snippet](https://paizo.com/threads/rzs43um7)
- Community debate exists about whether Player Core's class key-attribute boost wording ("+2") is an uncorrected legacy error; posters say it should be +1 under Remaster; not listed in errata. — [Paizo forums thread](https://paizo.com/threads/rzs4upk9)
- Alternate ancestry boosts (two free boosts ignoring ancestry boosts/flaws) remain in Player Core; voluntary flaws are optional. — [RPGBot](https://rpgbot.net/p2/remaster-transition-guide/); originally added via 2023 Core Rulebook errata — [Paizo blog via search](https://paizo.com/community/blog/v5748dyo6si7o)

**Alignment / divine**
- Alignment removed; edicts and anathema come from ancestry, class, and religion. — [RPGBot](https://rpgbot.net/p2/remaster-transition-guide/)
- PFS guide: alignment removed from PCs/NPCs; holy/unholy/sanctified traits; edicts/anathema voluntary unless deity/class mandates; PFS characters may not be sanctified unholy. — [Lorespire PFS Remaster guide](https://lorespire.paizo.com/tiki-index.php?page=pfs2guide._.Pathfinder-2e-Remaster)
- Foundry: alignment removed; good/evil damage → spirit damage with holy/unholy trait; alignment kept as inert hidden traits. — [Foundry pf2e wiki](https://github.com/foundryvtt/pf2e/wiki/Remaster-Changes)
- Term changes: law/chaos → order/dissolution (not formal alignment); positive/negative energy → vitality/void. — [RPGBot](https://rpgbot.net/p2/remaster-transition-guide/)

**Magic**
- Seven of eight spell schools removed; illusion remains a trait. Spell components removed: verbal → concentrate trait, somatic → manipulate; new subtle trait. — [Foundry pf2e wiki](https://github.com/foundryvtt/pf2e/wiki/Remaster-Changes)
- Spell level → spell rank. — [Wargamer](https://www.wargamer.com/pathfinder/remaster-changes); [RPGBot](https://rpgbot.net/p2/remaster-transition-guide/)
- Many cantrips no longer add spellcasting modifier to damage; any option granting a focus spell increases Focus Pool by 1; Refocus no longer requires spending a point first, recovers points (10 min per point); one shared spellcasting proficiency, innate spells auto-improve to expert at 12th. — [RPGBot](https://rpgbot.net/p2/remaster-transition-guide/)
- Witch patron themes and wizard arcane schools replaced with new options (legacy versions restored by Foundry's legacy module). Wizards and witches trained in class DC. — [Foundry pf2e wiki](https://github.com/foundryvtt/pf2e/wiki/Remaster-Changes); [RPGBot](https://rpgbot.net/p2/remaster-transition-guide/)
- PFS: CRB-chassis wizards may keep treating old spells as having schools but cannot treat new remaster spells as school spells. — [Lorespire](https://lorespire.paizo.com/tiki-index.php?page=pfs2guide._.Pathfinder-2e-Remaster)

**Renames (selected)**
- Flat-footed → off-guard; Attack of Opportunity → Reactive Strike; mephits → elemental scamps. — [RPGBot](https://rpgbot.net/p2/remaster-transition-guide/); [Wargamer](https://www.wargamer.com/pathfinder/remaster-changes)
- Shared class features: Alertness → Perception Expertise; Great Fortitude → Fortitude Expertise; Lightning Reflexes → Reflex Expertise; Incredible Senses → Perception Legend; Vigilant Senses → Perception Mastery; Divine/Primal/Arcane Spellcasting → Cleric/Druid/Wizard Spellcasting; Wild Empathy → Voice of Nature; Druidic → Wildsong. — [Foundry pf2e wiki](https://github.com/foundryvtt/pf2e/wiki/Remaster-Changes)
- Languages: Abyssal → Chthonian; Aquan → Thalassic; Auran → Sussuran; Celestial → Empyrean; Druidic → Wildsong; Gnoll → Kholo; Ignan → Pyric; Infernal → Diabolic; Sylvan → Fey; Terran → Petran; Undercommon → Sakvroth. — [Foundry pf2e wiki](https://github.com/foundryvtt/pf2e/wiki/Remaster-Changes)
- Spells: magic missile → force barrage; burning hands → breathe fire; mage armor → mystic armor; mage hand → telekinetic hand; dimension door → translocate; finger of death → execute; feather fall → gentle landing; produce flame → ignition (thematic replacement); neutralize poison/remove curse/remove disease → cleanse affliction; etc. — [Foundry pf2e wiki](https://github.com/foundryvtt/pf2e/wiki/Remaster-Changes); [Lorespire](https://lorespire.paizo.com/tiki-index.php?page=pfs2guide._.Pathfinder-2e-Remaster)
- Feats: Power Attack → Vicious Swing; Point-Blank Shot → Point Blank Stance; Inspire Courage-family → compositions (e.g., Inspire Heroics → Fortissimo Composition); Turn Undead → Panic the Dead; Smite Evil/Good → Smite; ki → qi feats/spells; many merges/removals. — [Foundry pf2e wiki](https://github.com/foundryvtt/pf2e/wiki/Remaster-Changes)
- Items: Bag of Holding → Spacious Pouch; Sunrod → Glow Rod; Tanglefoot bag → Glue Bomb; alignment ampoules removed. — [Foundry pf2e wiki](https://github.com/foundryvtt/pf2e/wiki/Remaster-Changes)

**Ancestries**
- Aasimar and tiefling consolidated into nephilim, distinguished via lineage feats; half-elf and half-orc → aiuvarin and dromaar versatile heritages no longer restricted to human. — [RPGBot](https://rpgbot.net/p2/remaster-transition-guide/)
- Ancestry renames: gnoll → kholo, grippli → tripkee; 5th-level ancestry weapon-expertise feats removed/merged into 1st-level Weapon Familiarity feats (crit specialization added). — [Foundry pf2e wiki](https://github.com/foundryvtt/pf2e/wiki/Remaster-Changes); [Lorespire](https://lorespire.paizo.com/tiki-index.php?page=pfs2guide._.Pathfinder-2e-Remaster)

**Classes**
- Player Core (Nov 15, 2023): bard, cleric, druid, fighter, ranger, rogue, witch, wizard. Player Core 2 (PFS-legal from Aug 12, 2024): alchemist, barbarian, champion, investigator, monk, oracle, sorcerer, swashbuckler. Magus etc. remain legacy until remastered. — [Lorespire](https://lorespire.paizo.com/tiki-index.php?page=pfs2guide._.Pathfinder-2e-Remaster)
- PC2 notes: alchemist uses versatile vials instead of infused reagents; oracle mysteries use the Cursebound condition; sorcerer legacy bloodlines can swap in remastered spells; PC2 dragon options (imperial/primal families) replace chromatic/metallic in PFS rebuilds. — [Lorespire](https://lorespire.paizo.com/tiki-index.php?page=pfs2guide._.Pathfinder-2e-Remaster)
- Community-reported PC2 changes (secondary/opinion): barbarian rage no AC penalty and not blocked after unconsciousness; sorcerer lost crossblooded evolution; monk ki → qi. — [GamingTrend review](https://gamingtrend.com/reviews/pathfinder-remaster-player-core-2-review-ill-be-playing-a-lizardfolk-viking-monk-for-this-campaign); [Paizo forums](https://paizo.com/threads/rzs4uu6v)

**Remaster-era book timeline** (Rage of Elements Aug 2023 → Player Core/GM Core Nov 2023 → Monster Core Mar 2024 → Howl of the Wild May 2024 → Player Core 2 Aug 2024 → War of Immortals Oct 2024 → Guns & Gears Remastered Feb 2025 → NPC Core Mar 2025 → Treasure Vault Remastered Jun 2025 → Battlecry! Jul 2025 → Monster Core 2 Nov 2025 → Dark Archive Remastered Feb 2026 → Impossible Magic Jul 2026). Lost Omens books continue (e.g., Divine Mysteries Dec 2024, Draconic Codex Nov 2025, Hellfire Dispatches Apr 2026, High Seas Jul 2026, Cheliax Oct 2026). — [Wikipedia: List of Pathfinder books](https://en.wikipedia.org/wiki/List_of_Pathfinder_books)
- New classes: Commander and Guardian announced for Battlecry! (2025); Necromancer and Runesmith (playtest Dec 2024) reported for Impossible Magic (July 2026) together with returning Magus and Summoner; Daredevil and Slayer playtest launched Feb 2026, final expected ~2027. — [ComicBook.com](https://comicbook.com/gaming/news/pathfinder-ttrpg-playtest-2-new-classes-bringing-total-over-30); [EN World](https://www.enworld.org/goto/post?id=9529127); [EN World](https://www.enworld.org/threads/pathfinder-2e-launches-playtest-for-daredevil-and-slayer-classes.717981/page-2)

**Errata**
- Fall 2024 errata: fixed stray "ability modifier" references in Player Core, improved several feats, Sure Strike got temporary immunity, PC2 fixes (You're Next action symbol → reaction; champion dedication gained the champion's aura). — [Paizo blog: Fall Errata Updates 2024 (search snippet)](https://paizo.com/community/blog/v5748dyo6yhto)

### Inferences
Data-model implications for a builder:
- Store attributes as integer modifiers plus a per-attribute `partialBoost` flag; implement boost application as a rule (if mod ≥ +4 → toggle partial; else +1). Level-1 boost sources: ancestry (fixed/free/flaw or alternate 2 free), background, class key attribute, four free; then sets of four at 5/10/15/20 (legacy level schedule assumed unchanged — verify).
- Model alignment as optional/legacy only; model edicts/anathema as free text + sanctification (holy/unholy/none) with deity constraints.
- Spells: `rank` not level; traits list replaces school + components; `illusion` remains a trait. Legacy spells should keep an optional `school` field for legacy wizards.
- Every content entry needs: `source` (book + page), `publicationStatus` (legacy/remaster), `license` (OGL/ORC), `remasterReplacement`/`legacyOf` links for renamed items (to support search by old names and mixed tables). Foundry pf2e already ships this concept (legacy data module; plans to search by old names).
- Class "chassis" versioning: a class can exist in a legacy and a remaster version (e.g., alchemist CRB vs PC2); feats may be shared. Version selection should be per-character with a per-campaign/per-table toggle ("Remaster only", "Remaster preferred + unreprinted legacy", "Legacy").
- Coexistence rule as used in organized play: same-name reprints act as errata; unreprinted legacy options remain legal; renamed replacements are optional alternatives — a sensible default policy for the app.

### Gaps
- Hit point calculation: no source found stating any change (believed unchanged: ancestry HP + (class HP + Con mod) per level) — verify in Player Core.
- Detailed per-class change lists for cleric (doctrines), champion (causes → holy/unholy cause redesign), and kineticist/other Rage of Elements content were not gathered from primary sources; would need AoN or the books.
- Versatile heritage list beyond nephilim/aiuvarin/dromaar, and PC2's ancestry roster (e.g., catfolk, hobgoblin, kholo, kobold, lizardfolk, ratfolk, tengu, tripkee — from memory, unverified) not confirmed.
- Whether Battlecry! and Impossible Magic shipped exactly as reported (Commander/Guardian; Necromancer/Runesmith + remastered Magus/Summoner) is supported by Wikipedia's book list (titles/dates) and pre-release reports but class contents weren't confirmed from post-release sources.
- No 2025–2026 errata documents were found; the most recent confirmed errata batch is Fall 2024.
- Official Paizo Remaster FAQ (paizo.com/pathfinder/remaster/faq) could not be fetched (403).
