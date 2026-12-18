# 0018: Build mode as a level timeline, one shared picker, and "Pick anyway" overrides

- **Status:** Accepted, 2026-12-18. Builds on [ADR 0017](0017-app-shell-autosave.md) (Build | Play, autosave). Replaces the creation wizard's stepper and the Build page's level list with chips described in [desktop.md](../desktop.md) before Phase 6 part 2.

## Context

The owner's second round of feedback ([ux-direction.md](../ux-direction.md), "Owner feedback, round 2", Build mode) asked for:

- a Build header strip with sub-sections, the attributes standing out most, smaller than Play's;
- a vertical level timeline as Build's main view, newest level at the top, each level a wide section sorted into categories, bulky detail expandable, a click on a choice opening its picker, and no "Level up to N" button;
- the creation steps bar kept only as a compact checklist, with the space used for content at 1st level;
- a gentle notice of the **required** choices still open, not of optional ones;
- pickers as a core part of the app: searchable, filterable, with the detail beside the list, and fast.

The design brief ([research/03-pathbuilder-ui-patterns.md](../research/03-pathbuilder-ui-patterns.md), R1–R10) turned these into sketches and a component tree. The owner then decided its four open questions ([ux-direction.md](../ux-direction.md), "Owner decisions"): Notes and the sheet inside Play; **plan ahead: yes**; ineligible options in a collapsed **Not eligible** group with reasons; **"Pick anyway" always allowed and always flagged**, with a note.

Only ideas were taken from Pathbuilder and the other builders the brief surveyed; no code, text or art.

## Decision

1. **Build is one vertical timeline of levels, newest at the top** (`BuildTimeline`, `LevelSection`).
   - Above the character's level sits a dashed ghost section, **Level N+1 – not reached**, whose **Reach level N+1** button replaces "Level up to N". **Plan further ahead** shows levels N+2–20. The current level's ⋯ menu has **Lower to level N−1**: the picks above the new level stay, as a plan.
   - The current level is open. Older levels fold to one line (their features and picks) unless they have open required choices or picks needing re-selection. The user's own open/fold choice wins for the session.
   - A slim rail of levels 20–1 jumps to a level and shows each level's state from the engine's level summary.
2. **A level is a fixed category column with a grid of cells.** The categories are the engine's (`SlotView.category`): origins, class features, attribute boosts, feats (one row per kind of feat), skills (trainings, increases, languages), spells and slots, and other choices. A pick's own choices (`SlotView.parentKey`, the slot whose pick asks for them) are indented under its cell and take its category. Class features are entries (`LevelSummary.featureEntries`) whose names open their rules text, with the choices they ask for under them. The spell slots a level adds are summarised (`LevelSummary.slotChanges`) and their cells shown on request when none is required. Two cell columns, fixed sizes, a state mark and edge colour per state: open, chosen, planned, needs re-selection, picked anyway.
3. **Every choice opens one shared picker** (`Picker`), a nearly full-screen dialog:
   - scope tabs when the options fall into kinds (the slot's own feats, dedications, other archetype feats, all), from `OptionView.scope`;
   - always-visible filters (level or rank range, rarity, traits, source, action cost) with removable tokens and one Reset, remembered per kind of choice for the session; a search over names, traits and rules text (`OptionView.text`);
   - a list in fixed columns, grouped **Eligible**, **Check yourself** (prerequisites the engine can't check, ADR 0016) and a collapsed **Not eligible** group with the reason on each row;
   - a detail pane that is never empty: the rules text, each prerequisite met, not met or to check (`OptionView.prerequisiteChecks`), the choices the pick will ask for (`OptionView.opensChoices`), and why an option is not eligible;
   - Choose, Clear, Cancel, a note; after a pick it moves on to the next open choice like it at that level. It is keyboard driven (search focused, ↑/↓, Enter, Esc) and exposes its open and filter times for the e2e.
   - Attribute boosts are placed in the boost table rather than one by one in the picker, though a boost slot still opens the picker from the open-choices line.
4. **"Pick anyway" overrides** (the owner's decision 4): any option the rules refuse can be picked anyway, in every profile, with an optional note.
   - The character file stores the pick as usual and records it in `build.pickOverrides[slot] = { selection, note? }` (schema 34; a 33 file reads with no overrides). An override counts only while the slot still holds that selection, so it can never vouch for a different pick. An ordinary pick or clearing the slot drops it. At most 200 overrides, notes up to 500 characters.
   - The `overrideSlot` patch skips the slot's refusal (that is its point) but still refuses a slot the character doesn't have. Validation stays informative: the slot still reads invalid in the domain, with its reason, but the view marks it `override`, it is not counted as needing re-selection, and a level or the character with only overrides counts as done.
   - It is visibly flagged wherever the pick shows: the cell (⚑, an ANYWAY tag, the note and the rules' reason in its tooltip), the level's header, the open-choices line, the Sheet's Feats & features card, and the undo label ("Chose X anyway").
5. **Planning ahead** (the owner's decision 2) uses what the domain already did: slots above the character's level are listed as planned, a pick there is accepted, and every pick is checked again whenever the slots are worked out, so reaching the level makes it count (or marks it for re-selection). The view adds the per-level planned count and the "a plan" labels; lowering the level keeps the picks above it as a plan.
6. **Required choices are the engine's** (`SlotView.required`, `BuildView.required`): origins, boosts, skills, languages, feats and other choices, and the spells a spontaneous caster must know. Prepared spells (chosen each day), voluntary flaws, familiar abilities, gear and details are not required. The open-choices line lists them with links and **Next ▸**, and Play's Build button shows the count. Play therefore also reads the build; in Play the sheet is asked for first so Play's edits are not slowed by it.
7. **The Build summary strip** groups the numbers: the attributes largest (key attribute ▲ from the boost table, partial boosts ½ from the domain's new `partialBoosts`, a brief highlight on the one that changed), then the defences (HP, AC, saves, Perception), then Class DC and Speed. It is sticky and smaller than Play's header; **Sheet** opens the live sheet as a peek.
8. **Creation is one page** with a compact sticky checklist (28 px) instead of the ten-step stepper: the campaign profile, the origin cards (what each pick grants, its rules text, its own choices), one boost table for every source and level (with flaws, voluntary flaws and alternate ancestry boosts; cells clickable only where the engine's boost sets allow, with the reason otherwise), the rest of 1st level in the timeline's rows, equipment and details.
9. **Content text everywhere it names something:** class features in the timeline, a **Feats & features** card on the Sheet (the engine's `features` call), and Strikes linking their weapon's entry (`StrikeView.entry`).
10. **The view model stays in the engine and is additive.** `SlotView` gained `required`, `category`, `entry`, `parentKey` and `override`; `OptionView` gained `prerequisiteChecks`, `actionCost`, `opensChoices`, `scope` and `text`; `LevelSummary` gained `featureEntries`, `slotChanges`, `requiredOpen` and `planned`; `BuildView` gained `required`, `overrides` and `boosts` (the boost table). The UI reads these and decides no rule; its helpers (`build-ui.ts`) are tested against the engine's own count.

## Consequences

- A character file at schema 34 carries `build.pickOverrides`; older versions of the app refuse a newer schema rather than overwrite it. The Pioneer reference rewriter also rewrites overridden selections.
- The old components (`LevelTimeline` with chips, `SlotPicker`, `LiveStrip`, the stepper) are gone, and the e2e drivers use the new cells and picker (`e2e/build.mjs`); `e2e/build-mode.mjs` covers the picker, overrides and planning.
- A pick took 240–270 ms (median) from click to the repainted cell in Chromium (p90 300–370 ms) as measured by the e2e, most of it the edit and the domain's slot reads after it. With the slot reads shared per document it takes about 160 ms in the page (p90 about 200 ms; the e2e's figure, which adds Playwright's click and polling, median 202–229 ms, p90 254–299 ms); the picker's list paints in 50–95 ms and its filters in under 30 ms. The boost table takes no click while a boost is being placed (the cells say so), so a fast second click can't read the slots before the first. See [desktop.md](../desktop.md), Measurements.
- The picker's "Pick anyway" is deliberately one extra confirmation away, not hidden behind a profile setting.
