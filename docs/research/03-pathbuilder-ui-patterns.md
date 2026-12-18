# Pathbuilder UI patterns: design brief for Build mode

Date: 2026-12-18. Written for the next UI iteration ([ux-direction.md](../ux-direction.md), "Owner feedback, round 2"). The baseline is the screenshot tour of nightly 0.1.15 (`screenshot-tour/`).

**Licensing.** This brief records *design ideas* only. Pathbuilder 2e is proprietary; Wanderer's Guide is GPL. Nothing here copies their code, artwork, icons or text. Labels such as "Class Feats" are quoted only to describe what a screen shows, and short messages are paraphrased. Do not reuse Pathbuilder's iconography (the gear-and-check plan icons, the shield AC badge art) or its colour scheme.

**Confidence tags** used throughout:

- **[V]** verified in this session: seen in a screenshot, or read on a primary page or in an issue report. A URL is given.
- **[S]** secondhand: a search-engine summary, or a third-party page that was not opened in full. Treat it as likely, not certain.
- **[I]** inferred, or general knowledge that was not re-checked in this session.

**Method and limits.** pathbuilder2e.com, Reddit, libredd.it, Patreon and the Paizo forums returned 403 to the fetch tool, so Pathbuilder's own pages and most Reddit threads could not be read. The best primary evidence was Pathbuilder's **public GitLab issue tracker**: 911 issues were pulled through the GitLab API and searched for UI vocabulary. Three bug reports there link **full-window screenshots of the web app on imgur** (2021, 2023 and 2025), which were viewed directly. YouTube transcripts were not tried. Nothing was logged into.

---

## TL;DR

1. **What Pathbuilder gets right, and we should adopt:**
   - All of a character's choices sit in **one always-visible "plan" column**, grouped by level.
   - Every open choice is a **labelled slot** ("Class Feat / Not Selected"), and numeric allocations carry a **remaining-count badge**.
   - Every pick opens a **modal picker with category tabs, a filter button, a list and a full rules-text detail pane**.
   - Options are **sorted with the eligible ones first** and the ineligible ones greyed out at the bottom.
   - Players can **plan future levels in advance**.
2. **What users dislike, and we should avoid:**
   - Manual saving.
   - Build and sheet mixed on one screen, with no view-only or play mode.
   - Dialogs that cover the whole page.
   - Filters that are hard to see or reset.
   - Prerequisite checks that are wrong and then block the pick with only a red message.
   - Selection state bugs: counts that go negative, picks that unselect themselves.
   - Poor screen-reader support.
   - A hard minimum window width.
3. **For our app:**
   - Make the **newest-first level timeline** the main Build view. Each level is a full-width `LevelSection` laid out as a **fixed grid of category rows**.
   - Every slot opens one shared **`Picker` dialog** with search, facet filters, eligibility groups and a detail pane.
   - Shrink the creation stepper to a **one-line checklist**.
   - Add a quiet **open-choices banner**.
   - Give the **attributes the main weight** in a grouped Build header.
   - Put a big **Build | Play switch** next to the character's name and campaign profile.

---

## 1. Where we are (0.1.15)

From the screenshots ([09](../../screenshot-tour/09-wizard-attributes.png), [10](../../screenshot-tour/10-level-up.png), [18](../../screenshot-tour/18-timeline.png), [13](../../screenshot-tour/13-play-mode.png)):

- **Build** is a three-to-four column layout:
  - a narrow level list on the left (levels **ascending**, each with wrapping outline chips such as "○ Skill feat");
  - a slot list ("Free archetype f… CHOOSE");
  - an option list with a filter box;
  - a detail pane, often empty ("Select an option to read it").
  - The level list is cramped and the detail pane mostly wasted. The chips wrap differently per level.
- **Header strip:** twelve equal number/label cells (STR…PER) plus "Full sheet". This is the "too homogeneous" strip the owner names.
- **Creation:** a ten-step horizontal stepper (Ancestry … Details) that takes a full row. Below it sit explanatory text, a voluntary-flaws chip row, and then the same three-pane slot/option/detail layout.
- **Mode switching** is scattered across "← Sheet", "Full sheet", "Level up / edit build", and the "Sheet | Play | Notes" segmented control. **Save** and **Discard** buttons are still present.
- The **picker** already offers:
  - an inline filter (↑/↓, Enter);
  - availability counts ("19 available, 4 with prerequisites to check yourself, 121 not available");
  - homebrew and rarity badges;
  - a details pane.

  It has no facets (traits, level, source, rarity) and no grouping, and it is not a dialog: it lives in the page layout.
- **Data** is already there (`engine/build-view.ts`):
  - `SlotView` has `status` (open/filled/planned/invalid/hidden), `group`, `label`, `hint`, `level`, `reason` and `empty`.
  - `OptionView` has `available`, `note`, `level`, `rarity`, `traits`, `prerequisites`, `source`, `homebrew`, `detail` and `unchecked`.
  - `LevelSummary` has `state`, `chips` and `features`.

  Most of the recommendations below are presentation changes over these types.

---

## 2. Sources consulted

| Source | What it gave | Tag |
|---|---|---|
| Pathbuilder GitLab issue tracker (public), via API: `gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version` | 911 issues. Exact UI labels, dialog buttons, prerequisite behaviour, the plan column, feature requests, state bugs | [V] |
| Screenshot A: web v22, Aug 2021, Sorcerer 6, linked from [issue #93](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/93) → `i.imgur.com/UTmmWq6.png` | Sheet header, skills list, tabs, spell table | [V] (old) |
| Screenshot B: Dec 2023, Rogue 2, linked from [issue #1202](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1202) → `i.imgur.com/MOltXqq.png` | Plan column at level 1–2, sub-choices, saves, skills | [V] |
| Screenshot C: Jan 2025, Sorcerer 1, linked from [issue #1956](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1956) → `imgur.com/a/zsON5Vs` | **Feat picker open**: tabs, filter button, list, detail pane; level-1 plan | [V] |
| [App Store listing](https://apps.apple.com/us/app/pathbuilder-2e/id6740821064) | Positioning ("planner and sheet"), reviews (accessibility complaint), version notes | [V] |
| [Demiplane patch notes 15](https://demiplane.com/blog/you-meet-the-prerequisite-for-these-patch-notes-15) | Nexus builder: prerequisite filter and slider, feats grouped by level, auto-open highest level | [V] |
| [Demiplane forum: "Builder is on the right track…"](https://forums.demiplane.com/t/builder-is-on-the-right-track-but-it-has-some-rough-edges/1128) | UX critique of a step builder: header height, remaining counts | [V] |
| [Demiplane launch update](https://forums.demiplane.com/t/pathfinder-nexus-characters-tools-launch-version-update/2732) | Builder vs sheet split | [V] |
| [Foundry package pf2e-leveler](https://foundryvtt.com/packages/pf2e-leveler) (MIT) | Level planner: per-level status, advisory vs enforced prerequisites, dimmed-with-badge | [V] |
| Foundry pf2e system MR (feat slot → pre-filtered compendium browser), [pf2e-rules-browser](https://foundryvtt.com/packages/pf2e-rules-browser) | Facets: trait, type, level range, rarity, source | [S] |
| D&D Beyond forum threads ([level-up](https://www.dndbeyond.com/forums/d-d-beyond-general/general-discussion/197617-leveling-up), [what needs to be done](https://www.dndbeyond.com/forums/d-d-beyond-general/general-discussion/52276-level-up-what-needs-to-be-done)) | Pending choices flagged with an outline and "!"; "Manage levels" | [S] |
| Paizo/Reddit threads via search summaries ([Paizo rzs43fic](https://paizo.com/threads/rzs43fic), [Paizo rzs42ih0](https://paizo.com/threads/rzs42ih0), r/Pathfinder2e "Pathbuilder first impressions" and "preferred digital character sheet") | Sentiment: great planner, weaker at the table; crowded feat lists; blocking dialogs | [S] |
| [groupfinder.eu library entry](https://groupfinder.eu/library/pathbuilder-2e) | "Plan the whole progression in advance" is the most-loved feature | [S] |

---

## 3. Findings

### 3.1 The per-level build view

**Pathbuilder (web).**

- **[V] A permanent "plan" column on the left of the sheet** holds every choice, level by level. A "Hide Plan" button sits in the header (screenshots A, B and C; issues [#2324](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2324), [#976](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/976) "plan page on the left", [#1015](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1015) "planning view on the left-hand side"). The rest of the window is the live sheet, so **build and sheet share one screen**.
- **[V] Levels run ascending, top to bottom, and all 20 are listed regardless of the current level.**
  - A bug report's steps say to make a level 1 choice, then "scroll down to the Level 6 choices" ([#2628](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2628)).
  - Another user complains that a shared link opens "with all future levels visible, as if to edit it (a *build mode*…)" and asks for a view-only mode ([#1374](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1374)).
  - The **current level is a number field in the sheet header** (screenshots A, B and C), and issues say "set level to 8" ([#1635](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1635)).
  - So "level up" is *changing that number*, and choices for higher levels can be made ahead of time. [S] This planning-ahead is the most-praised feature (groupfinder).
- **[V] Anatomy of a level in the plan** (screenshots B and C):
  - **Level header:** "Level 2" as a centred heading in the accent colour.
  - **Numeric allocations** come first, as **square icon buttons with a caption** ("Skill Increase", "Set Abilities", "Skill Training"). At level 1 the button shows **a large number: the picks still to make** (C shows "4" on Set Abilities and "2" on Skill Training). An old bug where that count went negative confirms it is a live counter ([#6](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/6)). A tick replaces the number when the allocation is complete (A, B).
  - **Choice cards** come next. Each is a full-width bordered card: icon, a small dim category line ("Class Feat", "Skill Feat", "Ancestry Feat", "Heritage"), then the pick in normal weight, or "Not Selected" in dim text when open.
  - **Class features** gained at that level follow as **plain text rows** ("Sneak Attack", "Surprise Attack", "Darkvision", "Free Feat: Forager"), with no card.
  - **A sub-choice is nested right under the feature that asks for it**, as an input-like box with a caption: "Select Racket → Thief Racket" under "Rogue's Racket", and "Select Assurance Skill → Medicine" under "Assurance".
- **[V] Origins above level 1.** At the top of the plan, Ancestry, Background and Class are three large cards (icon, category label, value) *before* the "Level 1" header (C). Heritage and the level-1 ancestry feat are ordinary cards inside level 1.
- **[V] Status.** An open slot reads "Not Selected" (plan and spell slots; [#1601](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1601)). An invalid pick shows red text under its card ("prerequisites not met or taken too many times", paraphrased; [#1662](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1662), [#913](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/913) "correctly highlighted in red"). There is no level-wide status badge in the screenshots.
- **[I] Spells** are not in the plan column. They are chosen in the **Spells tab** of the sheet, in "Not Selected" slots per rank (A, [#1601](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1601)). Repertoire and spellbook management is therefore split from the level plan.
- **[V] Weaknesses visible in the screenshots:**
  - The plan column is narrow (about 330 px at 1920 wide). Feat names and sub-choices are truncated or wrap.
  - Each level is a tall stack of cards, so a level-10 character means a lot of scrolling to reach the current level. There is no "jump to open choice" in the screenshots.

**Others.**

- **Demiplane Nexus [V]:**
  - Feats are grouped **by level** instead of paged.
  - The **highest available level opens automatically**.
  - Picks appear in a "class progression" section and can be removed there ([patch notes 15](https://demiplane.com/blog/you-meet-the-prerequisite-for-these-patch-notes-15)).
  - A fix note about Champions "stuck at 10/11 complete" implies a per-step completion counter [I].
- **pf2e-leveler (Foundry, MIT) [V]:**
  - A sidebar of levels 2–20 with **per-level completion status**.
  - Per-level notes and reminders, and a **"Clear level"** action.
  - Skill-increase buttons coloured by rank.
- **D&D Beyond [S]:** On the Class tab, level features are listed in order, and **features that still need a choice are outlined and marked with "!"**.

**Takeaway.**

- Pathbuilder's *content* per level is the right model: allocations, then feats, then features with nested sub-choices.
- Its *presentation*, a narrow ascending column of tall cards, is what the owner wants us to beat.
- The owner's request (newest at top, full width, categorised rows) fixes both of its weaknesses: scrolling to the current level, and truncation.

### 3.2 Pickers / selection dialogs

**Pathbuilder [V], from screenshot C and issues:**

- **A modal panel over the sheet area.** It leaves the plan column visible and covers the sheet.
- **Category tabs across the top** for a class-feat slot: Class Feats | Dedication Feats | Archetype Class Feats | All Feats. The Dedication and Archetype tabs give archetype access from a class-feat slot, and **"All Feats" is an escape hatch**.
- **A filter button** (funnel icon) at the top right opens the filter options. Issues mention trait filters ([#2532](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2532) "versatile trait filter", [#2478](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2478) "trip" matching "tripkee"), weapon group and hands filters, rarity ("turned on the Uncommon filter", [#1040](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1040)) and sort by level ([#1318](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1318)). Feats also have a "Requirements" dropdown filter ([#2354](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2354)).
- **The list** has one row per option: the name, an **action-cost glyph** after the name, and a **level number in a small box, right-aligned**. The selected row's name turns the accent colour.
- **The detail pane** (right, about two-thirds of the width) shows:
  - the name, action glyph and level;
  - a row of **trait chips**, including source-status chips such as "Legacy";
  - **bold inline labels** (Requirements, Trigger, Special) followed by the rules text;
  - the **source book abbreviation** in italics at the end.
- **Eligibility ordering:** a user describes "feats available being automatically at the top, and those not available being greyed out at the bottom" ([#1858](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1858)). Greyed options **can still be picked ("forced")**, which leaves a red prerequisite error under the slot ([#1043](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1043), [#2310](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2310), [#2454](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2454)). The reason it is greyed is **not** shown in the list, only after forcing.
- **Footer buttons: Accept, Cancel and "PRD"**, which opens the entry on Archives of Nethys ([#2541](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2541), [#633](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/633)). The pick is confirmed explicitly with Accept, not by clicking a row. Users ask for a **Clear** button ([#2541](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2541); [#263](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/263) "clear all" for spells).
- **Content options** live in the character options, not per picker: "allow legacy/outdated feats" ([#1601](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1601); [S] Paizo thread rzs42ih0). Free-archetype relaxations are there too ([#1662](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1662)).
- **Feature requests that show gaps:**
  - a default rarity filter, to hide rare options for new players ([#1994](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1994));
  - **filtering ancestries by boosts, flaws, size and senses** ([#1897](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1897));
  - **full-text search of ancestry descriptions** ([#2022](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2022));
  - filtering actions by whether the character meets their requirements ([#687](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/687), [#1607](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1607));
  - hiding equipment the character doesn't qualify for ([#2309](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2309));
  - a name filter in the load-character window ([#2546](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2546));
  - filtering by source ([#2129](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2129)).
- **Filter usability bugs:**
  - a user sorted by level, lost the formula list, and **could not find how to reset the filters** ([#1318](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1318));
  - the rarity filter hid items it should show ([#1040](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1040));
  - the filter icon was invisible in light mode ([#1649](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1649)).

**Others.**

- **Demiplane [V]** **hides** ineligible feats by default. A **slider temporarily reveals** them, and a preference turns the filter off. Variant rules have tooltips.
- **pf2e-leveler [V]:**
  - hides uncommon and rare by default;
  - offers an **"advisory" mode** (show prerequisite results) vs **"enforce"** (block);
  - shows **disallowed items dimmed with a red badge and the Select button disabled**, but still visible;
  - sorts **suggested items** to the top with a star.
- **Foundry pf2e [S]:** an empty feat slot opens the compendium browser **pre-filtered** to the slot's category and maximum level. Its facets are traits, level range, rarity and source.
- **[S]** An older Reddit post complained of sorting "through tons of junk" to find eligible feats. Eligibility sorting is the answer.

### 3.3 Character creation at level 1

- **Pathbuilder [V]:** there is no wizard. A new character opens the same sheet-plus-plan screen.
  - The plan starts with **Ancestry / Background / Class cards**, then Level 1 with the "Set Abilities" and "Skill Training" counters and the Heritage and Ancestry Feat cards.
  - A bug report's steps read "New Character → Get Started → tap the Class button, select, Accept → Save → under the level 1 choices…" ([#2628](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2628)).
  - Order is up to the player. The sheet beside the plan shows the result live.
  - Attribute boosts are one dialog ("Set Abilities") covering all sources. Picking the same attribute twice from one source gives red warning text ([#2242](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2242)).
- **Demiplane [V]:** a **step-by-step** flow that a reviewer found "understandable and approachable", with these complaints:
  - the menus, name and score header **took too much vertical space**, leaving the builder box small and cut off;
  - it should show **how many picks remain** ("select 3 more trained skills", paraphrased);
  - it was unclear which ancestry boosts could be changed;
  - the reviewer proposed **one consolidated boosts table**: columns ancestry, background, class and free boosts at 1, 5, 10, 15 and 20; rows the six attributes; final totals.
  - At launch the builder handles creation and starting gear, and "everything else" moves to the sheet.
- **D&D Beyond [I]:** a horizontal tab bar of steps (Class, Background, Species, Abilities, Equipment), each a scrolling page of accordions.

**Takeaway.**

- Pathbuilder spends almost no space on the *sequence*. It is a checklist of cards in the plan.
- Demiplane's stepper is approachable but wastes height. That is exactly the owner's complaint about our ten-step bar.
- Best of both: a **compact checklist** for orientation, and a **level-1 section that shows all origin choices at once** in a grid.

### 3.4 Attribute/defence summary header, and Build vs Play

- **Pathbuilder [V]** has one header for both uses (A, B, C):
  - row 1: [Hide Plan] [Level] [XP] [Character Name];
  - row 2: Size, Speed, then **STR DEX CON INT WIS CHA** as label-over-value pairs;
  - below: a **large AC shield badge**, an **HP bar** ("HP 56/56") with a shield row, and the **three saves**. In 2021 the saves were boxed buttons; in 2023 they are rows of proficiency letter, modifier and name.
  - A left column has Hero Points (three icons), Class DC, Perception and Initiative, then the skills.
  - Play actions (Rest, Add Condition, Add Custom Buff) are a button row at the top right.
  - Tabs: Weapons, Defense (formerly Armor), Gear, Spells, Pets, Details, Feats, Actions.
  - Visual weight: AC is the largest element, and attributes are small. There is **no Build/Play mode at all**: hiding the plan is the closest thing. [S] Players call it a better planner than an at-the-table sheet, and [V] a user asked for a view-only mode ([#1374](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1374)).
- **Demiplane [V]** keeps building and the sheet as separate screens. A critic asked for a compact one-line identity: name, level, ancestry, class.
- **D&D Beyond [S]** keeps the builder and sheet separate, linked by a "Manage" or "Edit" button near the name.

**Takeaway.** Nobody does an explicit, prominent mode switch well. Our owner wants one, which is a chance to do better than Pathbuilder. In Build mode the header should show *what the choices change*: the attributes first. In Play mode it should show *what the table asks for*: HP, AC, saves and Perception.

### 3.5 Notifications of remaining choices

- **Pathbuilder [V]:** only local signals. The remaining-count numbers on allocation buttons, "Not Selected" in dim text, and red error text under invalid picks. There is **no global "you have N open choices" indicator** in the screenshots. [S] D&D Beyond uses a "!" marker per feature. [V] Demiplane has a per-step "n/m complete" counter.
- **State bugs to learn from [V]:**
  - a skill increase that unselects itself when its box is clicked again ([#1482](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1482));
  - a slot that let a player pick an already-trained skill with no warning ([#1617](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1617));
  - an orphaned "0 custom skill increases" label ([#817](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/817));
  - a stale extra skill choice after removing the feat that granted it, until save and reload ([#2213](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2213));
  - a gnome's primal-only cantrip slot that accepts any cantrip without a warning ([#2242](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2242)).

  Counts and warnings must be **derived from the engine on every change**, never kept as UI state.

### 3.6 Compact skills lists and dense lists

- **Pathbuilder [V]** (A, B): the skills sit in a narrow fixed column (about 220 px). Each row is a **[roll icon] [proficiency letter in a small coloured circle: U/T/E/M/L] [modifier, fixed width] [skill name]**. **The value comes before the name**, so there is no gap between them, whatever the name's length. Lores sit in alphabetical order with the rest ("Lore: Elf"). Saves, Perception and Class DC use the same row pattern. In the 2021 screenshot, long lore names are truncated ("Lore: Genealogy or He…").
- **Spell list [V]** (A) is a table: a "Cast" button, then name, action glyph, duration, range, save and area columns, under a per-rank heading with **slot pips**. The columns are fixed, so rows line up across ranks.
- **Pets [V]** (B): a second-level tab row ("Young Cat | Young Horse") and a compact two-column stat block.

**Takeaway.** Use the same row grammar everywhere: *proficiency badge, fixed-width value, name*, in a fixed-width column. This is exactly the owner's "related information close together; arrangement must not shift with content".

---

## 4. Pitfalls users report in Pathbuilder, and what we do instead

| Pathbuilder pitfall | Evidence | Our rule |
|---|---|---|
| Manual Save step; unsaved state can be lost or stale | [V] "Tap Save" in repro steps ([#2628](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2628)); stale until save and reload ([#2213](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2213)); save prompts mid-browse ([#1513](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1513)) | Autosave every change; undo and history; a quiet "Saved" status (owner, round 2) |
| Build and sheet are one screen; shared links open "in build mode" | [V] [#1374](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1374) | A distinct Build / Play switch; Play is the default for an existing character |
| Ineligible options are greyed with no reason until forced; then only a red error | [V] [#1043](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1043), [#2454](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2454), [#867](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/867) | Show the *reason* in the row and a per-prerequisite ✓/✗ list in the detail pane; "Pick anyway" is an explicit, logged override |
| Prerequisite checker wrong (many issues) and blocking | [V] dozens of "greyed out but I qualify" issues | Unchecked free-text prerequisites go in a "check yourself" group (our existing `unchecked`); never hard-block where the engine is unsure |
| Filters hidden behind an icon, hard to reset, buggy | [V] [#1318](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1318), [#1040](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1040), [#1649](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1649) | Facets always visible as a sidebar; active filters shown as removable tokens; one "Reset" |
| No Clear in pickers | [V] [#2541](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2541), [#263](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/263) | Every picker has Clear; every slot has a clear action |
| Counter and selection state bugs | [V] [#6](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/6), [#1482](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1482), [#817](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/817) | Counts derived from the engine's `SlotView`s only; toggling a picked option never silently unpicks it |
| Dialogs cover the whole page | [S] Paizo thread | The picker leaves the level section's context visible (title, slot), or is a wide side drawer; Esc closes it |
| Narrow plan column truncates names | [V] screenshots A and B, [#93](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/93) | Full-width level sections |
| Hard 1000 px minimum enforced as an error | [V] [#2324](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2324) | Responsive down to about 1024 px; below that, a dismissable notice, never a block |
| Screen reader cannot reach creation controls | [V] App Store review | Real buttons, labels, headings per level, focus management in the picker |
| The "PRD" link-out is the only rules reference; dead links | [V] [#780](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/780) | Full rules text is in the app (we have it); a link-out is optional |

---

## 5. Recommendations for our app

Each recommendation names the owner's feedback point (round 2) it answers.

### R1. Character header and mode switch (owner: Build vs Play obvious and one click; profile near the name; autosave)

One `CharacterHeader` for both modes. A large segmented **Build | Play** control sits in it, not in the app's top bar, because the modes belong to the open character.

```
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ ← Characters   Orla Penhallow                     ╔═══════════╦═══════════╗   ↶ ↷  ✓ Saved │
│                Level 9 · Lizardfolk Champion      ║  ⚒ BUILD  ║  ⚔ PLAY   ║   ⋯           │
│                ◈ Campaign: Default (FA, PwL)  ⓘ   ╚═══════════╩═══════════╝               │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

- The active mode is a filled tab in a distinct accent per mode, so the colour alone tells you where you are. Suggested: Build is amber/bronze and Play is teal; pick from the theme tokens. A thin bar of the same colour runs under the header.
- When there are open required choices, a small count badge sits on the Build tab in Play mode ("⚒ BUILD ③").
- The campaign-profile chip opens the profile editor and lists its optional rules on hover.
- No Save/Discard buttons. Undo/redo and the history modal stay.
- A keyboard shortcut toggles the mode (for example Ctrl+B / Ctrl+P). Show it in the tooltip.
- The "⋯" menu holds rarely used actions: duplicate, export, delete, "Open this character at start-up", and **"Random character…" for testing** (owner: move Random out of the main toolbar).
- Fold "Full sheet" into Play. A read-only sheet drawer can stay in Build as a peek.

### R2. Build header strip, grouped with attributes first (owner: strip too homogeneous; attributes stand out in Build)

`BuildSummaryStrip` replaces `LiveStrip`. It has three groups with different weights, and stays compact (about 88 px high at 1280 wide).

```
┌ ATTRIBUTES ─────────────────────────────────────┐ ┌ DEFENCES ─────────────────────┐ ┌ OTHER ─────────┐
│  STR   DEX   CON   INT   WIS   CHA              │ │  HP 125   AC 15               │ │ Class DC 23    │
│  +3    +0    +3    +1    +1    +1               │ │  Fort +9◆ Ref +4◆ Will +5◆    │ │ Speed 25 ft    │
│  ▲key        ◦◦ partial                         │ │  Perception +3                │ │ Key: STR       │
└─────────────────────────────────────────────────┘ └───────────────────────────────┘ └────────────────┘
```

- Attribute values are the **largest type** in Build mode, about 1.6× the defence numbers.
  - The **key attribute** is marked.
  - A **partial boost** (an attribute at +4 or above with one boost of a pair spent) shows a half-pip, because the next boost matters while building.
  - A change from the last edit **flashes briefly** (+1 highlight for about 1 s), so the effect of a pick is visible. This is the Pathbuilder benefit of a live sheet beside the plan, at a fraction of the space.
- Defences are smaller and grouped. The breakdown popovers stay (they exist already).
- Play mode keeps its own, larger defensive header (screenshot 13 is already close). Attributes are the smallest group there.

### R3. The level timeline as the main Build view (owner: vertical, newest at top, wide sections, categorised, expandable, click → picker, no "Level up" button)

**Page layout:** the summary strip, the open-choices banner (R5), then the timeline at full width. A slim **level rail** (1–20, about 40 px) on the right edge gives quick jumps and shows status dots. This replaces the current left level list.

```
┌ BuildSummaryStrip ────────────────────────────────────────────────────────────────┐
├ ⚑ 3 required choices open: L9 Lizardfolk feat · L9 Skill increase · L8 Skill feat  [Next ▸] ┤
│                                                                                ┌──┐
│ ┌ + Level 10 ── not reached ─────────────────── [Reach level 10] [Plan ahead ▾]┐ │20│
│ └─────────────────────────────────────────────────────────────────────────────┘ │..│
│ ┏ LEVEL 9 ── current ─────────────────────────────────── 2 open ── [⋯] ━━━━━━━┓ │10│
│ ┃ Class features  Champion Expertise ▸ · Reflex Expertise ▸ · Relentless       ┃ │●9│
│ ┃                 Reaction ▸ · Sacred Body ▸                                   ┃ │○8│
│ ┃ ───────────────────────────────────────────────────────────────────────────  ┃ │ 7│
│ ┃ Feats          │ Ancestry feat   [ ○ Choose a Lizardfolk feat…          ▸ ]  ┃ │..│
│ ┃ ───────────────────────────────────────────────────────────────────────────  ┃ │ 1│
│ ┃ Skills         │ Skill increase  [ ○ Choose a skill to raise…           ▸ ]  ┃ └──┘
│ ┃ ───────────────────────────────────────────────────────────────────────────  ┃
│ ┃ Spells & slots │ ▸ No changes                                                ┃
│ ┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛
│ ┌ LEVEL 8 ─────────────────────────────────────────────── 1 open ─ ▾ ─────────┐
│ │ Feats    │ Champion feat  [✓ (a feat)               ]  Free archetype [✓ …] │
│ │          │ Skill feat     [○ Choose…               ▸]                       │
│ └──────────────────────────────────────────────────────────────────────────────┘
│ ┌ LEVEL 7 ── ✓ complete ─ Skill increase: Athletics → Master · General feat: Toughness ▸ ┐  (collapsed)
│ …
│ ┌ LEVEL 1 ── ✓ complete ───────────────────────────────────────────────────── ▸ ┐  (origins, see R4)
```

The `LevelSection` component:

- **Header row:**
  - "Level N" in large type;
  - a state tag (current, complete ✓, n open, needs re-selection ⚠, planned);
  - a one-line summary of the picks when collapsed;
  - a "⋯" menu: clear this level's picks, add a custom note, add a manual adjustment for this level.
- **Body: a fixed two-column grid.** The left column holds category labels at a fixed width (about 140 px). The right column holds a **ChoiceGrid** of `ChoiceCell`s, two per row at ≥1280 px and one per row below, so cells **never wrap unpredictably**. The category order is fixed:
  1. Class features: name links, each expandable to a short rules summary.
  2. Attribute boosts.
  3. Feats: ancestry, class, free archetype, skill, general, bonus.
  4. Skills: increases, training.
  5. Spells & slots: new slots per rank, repertoire or spellbook additions, signature spells.
  6. Other choices: sub-choices a feature asks for, as in Pathbuilder. **Sub-choices are rendered directly under the cell that created them**, indented, for example "Assurance → skill: Medicine".
- **Empty categories are omitted.** Whatever categories are present keep the order above.
- **`ChoiceCell`:** a status icon (○ open, ✓ filled, ⚠ invalid, ◌ planned), the slot label (small, dim), then the pick's name or "Choose…" (normal weight), and "▸" to open the picker.
  - Open cells use a dashed amber outline. Invalid cells use red, with the `reason` on a second line.
  - The whole cell is the button target.
  - Hovering or focusing a filled cell shows a popover with the pick's summary (traits and a short rules excerpt).
- **Expandable detail** for bulky changes: "Spell slots: +1 rank-5 slot, +1 rank-3 slot ▸" expands to the slot table. Class feature descriptions work the same way. Collapsed by default.
- **Ordering and expansion rules:**
  - Newest level at the top. The current level is expanded.
  - Any level with open or invalid choices is expanded.
  - Complete past levels are collapsed to a one-line summary.
  - Scrolling down goes back in time.
- **Adding levels:** the top section is a ghost card for **level N+1** with "Reach level N+1". Clicking it sets the level, and the new section expands in place. No separate "Level up to N" button. "Level down" moves into the level section's ⋯ menu.
- **Planning ahead** (Pathbuilder's most-loved feature, [S]): "Plan ahead ▾" reveals ghost sections for N+1…20 above, in muted styling, where picks are stored as `planned`. Planned picks never count as open choices.
- **Changing an earlier pick** keeps today's behaviour: later picks it breaks are flagged ⚠ and counted in the banner.

### R4. Level 1: origins and a compact creation checklist (owner: the step bar takes too much space; use the space at level 1)

At level 1 (and in the creation flow) the Level 1 section gets an **Origins block** above its normal categories. It is a 2×2 grid of large `OriginCard`s (Ancestry, Heritage, Background, Class; Deity when the class needs one). Each card shows the pick and what it grants, so the player sees consequences without opening anything:

```
┌ Ancestry ───────────────────────────┐ ┌ Heritage ────────────────────────────┐
│ Gnome                         ▸     │ │ ○ Choose a heritage…           ▸     │
│ HP 8 · Small · 25 ft · Low-light    │ │                                      │
│ Boosts CON, CHA, free · Flaw STR    │ │                                      │
└─────────────────────────────────────┘ └──────────────────────────────────────┘
┌ Background ─────────────────────────┐ ┌ Class ───────────────────────────────┐
│ Scholar                       ▸     │ │ Wizard                         ▸     │
│ Boosts INT/WIS, free · Arcana,      │ │ Key INT · HP 6 · Trained: Arcana +2  │
│ Academia Lore · Assurance           │ │ skills · Spellbook, Arcane School    │
└─────────────────────────────────────┘ └──────────────────────────────────────┘
Attributes   [ AttributeBoostTable: see below ]
Skills       Trained 5 of 7 ○○   [Choose ▸]        Languages 3 of 4 ○  [Choose ▸]
Feats        Ancestry feat [○ Choose…▸]   Class feat [✓ Reach Spell]
Spells       Cantrips 5 of 5 ✓ · Spellbook rank 1: 2 of 2 ✓   [Manage ▸]
```

- **The creation stepper becomes a one-line `CreationChecklist`:** "✓ Ancestry ✓ Heritage ✓ Background ✓ Class ○ Attributes ○ Skills 2 ○ Feats 1 ○ Spells …". Each item is small, the row is about 28 px high, and it is sticky under the header. Clicking an item scrolls to its block. Optional items (equipment, details) show in muted text with no ○, so they never read as "incomplete".
- **Attributes as one table** (the Demiplane critic's idea, which fits PF2e well). `AttributeBoostTable` has rows for the six attributes and columns for each boost source: ancestry (with any flaw), background, class key, the four free boosts, then levels 5, 10, 15 and 20, and finally the total.
  - Each cell is a toggle. Illegal cells are disabled with a tooltip giving the reason ("already boosted by this source").
  - The column header shows "2 of 4" remaining.
  - Voluntary flaws and alternate ancestry boosts go in a compact option row above the table, not in full-width cards.
  - The same table, filtered to one column, appears in levels 5, 10, 15 and 20.
- Keep the short explanatory sentence per block, collapsed behind an "ⓘ About boosts" link once the player has seen it (owner: explain everything, without permanent clutter).

### R5. Remaining-choices notice (owner: gentle notice at the top for required choices only)

- `OpenChoicesBanner` sits under the summary strip in Build mode, as one quiet line (info colour, not a warning colour): "⚑ 3 required choices open: L9 Lizardfolk feat · L9 Skill increase · L8 Skill feat [Next ▸]".
  - Each item is a link that scrolls to the cell and focuses it.
  - "Next" cycles through them.
  - It collapses to "⚑ 3 open" when long.
  - It disappears when nothing is open. It never shows for equipment, details, notes or planned levels.
  - Invalid picks (⚠) get their own red item: "1 pick needs re-selection".
- **In Play mode** only the badge on the Build tab shows (R1). There is no banner during play.
- **"Required" is defined by slot kind** in the engine: ancestry, heritage, background, class, boosts, skill training and increases, feats, languages, and spells the class must pick. Expose it as a `required: boolean` on `SlotView`, so the UI never guesses.
- Counts come only from the engine's `SlotView` list on every change. This avoids Pathbuilder's stale and negative counter bugs.

### R6. One `Picker` component for every choice (owner: pickers are core; only what the character may take; searchable, filterable, detail beside the list; fast)

A **wide modal or side sheet** about 80% of the window wide. Its header names the slot and its context, so the player never loses track ("Level 4 · Champion feat · up to level 4"). Esc or ✕ closes it, and the slot's level section stays visible behind the dim.

```
┌ Choose: Level 4 Champion feat (up to level 4) ───────────────────────────────────────────── ✕ ┐
│ [Class feats] [Dedications] [Archetype feats] [All feats]          🔎 Search name, traits, text │
├──────────────┬────────────────────────────────────────────┬────────────────────────────────────┤
│ FILTERS      │ ELIGIBLE (19)                     Lvl  Src │ Feat B                   Feat 4  ◆ │
│ Level  1 ━━4 │  Feat A                    ↺      2   PC2  │ [Champion] [trait] …               │
│ Rarity       │  Feat B ✓ current          ◆      4   PC2  │ Prerequisites                      │
│  ☑ Common    │  Feat C                           4   PC2  │  ✓ Champion   ✓ trained Religion   │
│  ☐ Uncommon  │  …                                         │ Source: Player Core 2              │
│ Traits       │ CHECK YOURSELF (4)                         │ ────────────────────────────────── │
│  [+ trait ▾] │  Example feat  "requires a faction"   4    │ Rules text, full, with action      │
│ Source       │ NOT ELIGIBLE (121)  ▸ show                 │ glyphs and inline links to traits  │
│  ☑ PC1 ☑ PC2 │  Example feat  ✗ needs Expert Religion 4   │ and conditions.                    │
│ Actions ◆◆◆↺ │                                            │ Also asks you to choose: —         │
│ [Reset]      │                                            │ [📝 Note]                          │
├──────────────┴────────────────────────────────────────────┴────────────────────────────────────┤
│ 19 eligible · 4 to check · 121 not eligible           [Clear pick]   [Cancel]   [Choose Feat B]  │
└───────────────────────────────────────────────────────────────────────────────────────────────┘
```

- **Scopes are tabs** (from Pathbuilder): the slot decides which tabs exist. A class-feat slot under Free Archetype gets Class / Dedications / Archetype feats, and the "All feats" tab is available only when the profile allows it. A skill-feat slot gets Skill feats / All. Tabs show counts.
- **Facets live in an always-visible left rail**, never behind an icon:
  - a level range slider (capped by the slot);
  - rarity (Common on by default; Uncommon and Rare per the profile's access rules);
  - traits as a type-ahead multi-select with AND/OR;
  - source books from the profile, with homebrew packs marked;
  - action cost for feats and spells; tradition and rank for spells; price and level for items.
  - Active facets also appear as removable tokens above the list, with **one Reset**. Remember the last facets per slot kind for the session.
- **Search** covers name, traits and **full rules text**, so players can find "darkvision" or "Tiny" in ancestry text (Pathbuilder requests [#2022](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/2022) and [#1897](https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version/-/work_items/1897)). Name matches rank first.
- **Three eligibility groups** map to the existing `OptionView` fields:
  - **Eligible** (`available`).
  - **Check yourself** (`unchecked`): free-text prerequisites. Pickable after a one-line confirmation.
  - **Not eligible**: collapsed by default, shown dimmed, with the **reason inline** (`note`).
  - This improves on Pathbuilder, which greys options out without saying why, and on Demiplane, which hides them.
- **List rows use fixed columns:** name, then a current ✓ marker, a rarity marker, the action glyph, a right-aligned level, and a source abbreviation. One line per row, no wrapping chips. A homebrew badge sits in a fixed-width column.
- **The detail pane is always filled:**
  - The first eligible option is preselected on open, or the current pick if there is one. This fixes today's empty "Select an option to read it".
  - It shows the full rules text, trait chips with hover definitions, and **prerequisites as a checklist against this character** (✓/✗/?).
  - It shows the source book, and **follow-up choices this pick will open** ("You'll also choose a skill"), so players aren't surprised.
  - It has a note button (existing `EntryNoteButton`).
- **Confirmation:**
  - Single click or arrow keys select and preview. **Enter, double-click or "Choose" confirms** and closes.
  - "Clear pick" empties the slot. Cancel leaves it unchanged.
  - The change autosaves and can be undone.
  - For a multi-pick slot (skills 5 of 7, cantrips 5 of 5), the list has checkboxes, a "n of m" counter in the footer, and "Done".
- **Override:** "Pick anyway…" on a not-eligible row (house rules), recorded as a manual override and listed in the issues panel. This keeps the Pathbuilder "force" escape hatch but makes it visible.
- **Variants built on the same component:**
  - `Picker` in list mode for feats, spells, items, deities and languages.
  - **Card mode** for ancestry, heritage, background and class: a grid of cards with key facts (HP, size, speed, boosts, senses), and facets for those facts (Pathbuilder request #1897).
  - **Matrix mode** for skill training and increases: a table of skills × rank with the allowed cells clickable, and the reason shown on disabled cells.
- **Performance:** pre-index options per slot kind in the engine worker. Keep keystroke filtering local and under 16 ms for about 5,000 rows. Virtualise the list.

### R7. Compact skills list (owner: Play skills far too wide, gap between name and value)

`SkillList` uses a fixed CSS grid. Value and name are adjacent, and the column is never stretched:

```
SKILLS                        (two columns at ≥1280 px; width ≈ 2 × 210 px)
T +12  Acrobatics             U  +3  Medicine
E +10  Arcana                 T  +8  Nature
U  +3  Athletics              …
T  +8  Lore: Academia
```

- Grid columns: `[rank badge 2ch] [modifier 4ch, right-aligned, tabular numerals] [name 1fr, max 22ch, ellipsis with full name on hover]`. Put `max-width` on the card, not `width: 100%`. The value precedes the name, as in Pathbuilder, so name length never moves it.
- Rank badges U, T, E, M and L use fixed colours and a fixed width, with a legend tooltip.
- Use the same `StatRow` component for saves, Perception, class DC and spell DCs, so every list shares one grammar.
- Optional suffixes go in a fixed trailing column, not inline: an armour-check-penalty marker, Assurance, a roll button.
- In Build mode the same list appears inside the skill-increase matrix (R6).

### R8. Rows and columns, and chips (owner: consistent rows and columns; vertically centred chip text)

- Prefer `ChoiceGrid` and table layouts over flex-wrap chip runs for anything that is a *list of things*: level chips, profile rule tags, origin facts. Keep chips only for *traits*, where wrapping is expected, inside the detail pane.
- **One `Tag` component** for all badges and chips. Use `display: inline-flex; align-items: center;` with an explicit `height` and `line-height: 1`, and no vertical padding asymmetry. Small-caps or uppercase text sits high in many fonts, so add a 1 px optical offset if needed, or use `text-box-trim` where the webview supports it. Check WebKitGTK (Linux Tauri) and WebView2 separately before relying on it [I]. Fix it once in the shared component and replace ad-hoc `Badge` uses. (Commit `dede10b` already trims badge labels to cap height in `app.css`. Check it in all three webviews, and route any new chip-like element through the same rule.)

### R9. Explain everything (owner: descriptive text for features and things)

- Game content: the picker detail pane, cell hover popovers, and expandable class features all show rules text the engine already has.
- App concepts get a small `HelpTip` (ⓘ) with **our own** one- or two-sentence text, kept in one `help.tsx` registry (it exists). It covers campaign profile, optional rules (FA, ABP, PwL…), manual adjustment, planned pick, check-yourself prerequisite, partial boost, Build vs Play.
- The empty states explain what to do next ("Choose a heritage. Your ancestry's heritages are listed; versatile heritages are in the second tab").

### R10. Accessibility and resilience (Pathbuilder pitfalls)

- Every `ChoiceCell` and picker row is a real button with an accessible name ("Level 4 Champion feat, not chosen"). Each level is a heading for screen-reader navigation. The picker traps focus and returns it to the cell on close.
- No hard minimum window size. Below about 1100 px the picker drops the facet rail into a "Filters" popover, and the level grid goes to one column.

---

## 6. Suggested component structure

```
CharacterView
├─ CharacterHeader            name · level · ancestry/class · CampaignProfileChip · ModeSwitch · undo/redo · SaveStatus · ⋯ menu
├─ BuildMode
│  ├─ BuildSummaryStrip       AttributeGroup (dominant) · DefenceGroup · OtherGroup
│  ├─ CreationChecklist       (level 1 / creation only; one sticky line)
│  ├─ OpenChoicesBanner       required open + invalid, links to cells
│  ├─ LevelTimeline           newest first; NextLevelGhost; PlanAheadGhosts; LevelRail (jump + status dots)
│  │  └─ LevelSection         header (state, summary, ⋯) · CategoryRow[]
│  │     ├─ OriginsBlock      (level 1) OriginCard × 4–5
│  │     ├─ AttributeBoostTable (levels 1, 5, 10, 15, 20)
│  │     ├─ CategoryRow       label · ChoiceGrid
│  │     │  └─ ChoiceCell     status · slot label · pick · ▸ ; nested SubChoiceCell[]
│  │     └─ ExpandableDetail  slot tables, class feature texts
│  └─ Picker (portal)         ScopeTabs · FacetRail · ActiveFacetTokens · OptionList (grouped, virtualised) · DetailPane · Footer
│     variants: list | cards (origins) | matrix (skills) | multi (n of m)
└─ PlayMode                   (unchanged structure; SkillList/StatRow, defensive header)
Shared: Tag, StatRow, SkillList, HelpTip, RulesText
```

**Engine and view additions this implies** (small, view-model only):

- `SlotView.required`;
- `SlotView.category`: the fixed category order of R3, distinct from `group`;
- `SlotView.parentKey`, for nesting sub-choices;
- `OptionView.prerequisiteChecks[]`: each item with a status of ✓, ✗ or unknown;
- `OptionView.actionCost`;
- `OptionView.opensChoices[]`;
- `LevelSummary.slotChanges`, for the expandable spell-slot detail.

---

## 7. Mapping to the owner's round-2 points

| Owner point | Recommendation |
|---|---|
| Pathbuilder as main reference | §3 (what it does), R3 and R6 (what we take), §4 (what we avoid) |
| Save automatically | R1 (no Save/Discard), §4 row 1 |
| Explain everything | R6 detail pane, R9 HelpTip, R4 "About boosts" |
| Pickers are core | R6 |
| Related info close; layout must not shift | R7 value-before-name grid; R3 fixed category grid |
| Consistent rows and columns | R3 ChoiceGrid, R6 fixed list columns, R8 |
| Chips not vertically centred | R8 single `Tag` component |
| Top bar: drop Homebrew, rename to "Campaign profiles" | Out of scope here; R1 puts the profile chip next to the character |
| Build vs Play obvious, one click | R1 ModeSwitch with mode colours and a shortcut |
| Campaign profile near the name | R1 CampaignProfileChip |
| Open at start-up | R1 ⋯ menu |
| Random character to a secondary menu | R1 ⋯ menu (or Settings → Developer) |
| Header strip too uniform; attributes stand out in Build | R2 |
| Vertical timeline, newest at top, wide sections, categorised, expandable, click → picker, no "Level up" button | R3 |
| Creation bar too big; use the space at level 1 | R4 CreationChecklist, OriginsBlock, AttributeBoostTable |
| Gentle notice for required choices only | R5 |
| Play skills too wide, big gap | R7 |

---

## 8. Open questions for the owner

1. **Where do Notes and the full sheet live?** Option A: Build | Play at the top level, with Notes as a tab inside Play. Option B: a third, smaller "Notes" tab beside the two mode buttons. Recommendation: A, with a notes icon in the header that opens Notes in either mode.
2. **Planned future levels:** do you want Pathbuilder-style planning ahead (R3 "Plan ahead"), or should the timeline stop at the current level + 1?
3. **Should not-eligible options be visible by default** (collapsed group, Pathbuilder-like) or hidden behind a toggle (Demiplane-like)? Recommendation: a collapsed group with reasons.
4. **Should "Pick anyway" overrides be allowed** in every profile, or only when a profile's house rule enables them?

---

## Sources

- Pathbuilder 2e web issue tracker (public): https://gitlab.com/doctor.unspeakable/pathbuilder-2e-web-version (issues cited inline as #n, at `/-/work_items/n`)
- Screenshots linked from those issues: https://i.imgur.com/UTmmWq6.png (issue #93), https://i.imgur.com/MOltXqq.png (issue #1202), https://imgur.com/a/zsON5Vs (issue #1956)
- Pathbuilder 2e on the App Store: https://apps.apple.com/us/app/pathbuilder-2e/id6740821064
- groupfinder.eu library entry (search summary only): https://groupfinder.eu/library/pathbuilder-2e
- Demiplane patch notes 15: https://demiplane.com/blog/you-meet-the-prerequisite-for-these-patch-notes-15
- Demiplane forum critique: https://forums.demiplane.com/t/builder-is-on-the-right-track-but-it-has-some-rough-edges/1128
- Demiplane launch update: https://forums.demiplane.com/t/pathfinder-nexus-characters-tools-launch-version-update/2732
- pf2e-leveler (Foundry module, MIT): https://foundryvtt.com/packages/pf2e-leveler
- pf2e-rules-browser (Foundry module): https://foundryvtt.com/packages/pf2e-rules-browser
- D&D Beyond forums (search summaries only): https://www.dndbeyond.com/forums/d-d-beyond-general/general-discussion/197617-leveling-up, https://www.dndbeyond.com/forums/d-d-beyond-general/general-discussion/52276-level-up-what-needs-to-be-done
- Paizo forum threads (403 to fetch; search summaries only): https://paizo.com/threads/rzs43fic, https://paizo.com/threads/rzs42ih0

**Owner answers (2026-12-18):** 1 → A (Build | Play; Sheet and Notes inside Play, notes icon in the header); 2 → yes, plan ahead; 3 → collapsed group with reasons; 4 → always allowed, visibly flagged. See docs/ux-direction.md.
