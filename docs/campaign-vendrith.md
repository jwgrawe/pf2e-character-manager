# Campaign setting: Vendrith

The owner's campaign setting has a public wiki at <https://ilija-the.github.io/vendrithvault/>. It is built with Quartz from Obsidian Markdown. Its content is the setting authors' own homebrew. We may use it for tests and examples in this private project. A full import of everything game-mechanical is planned for later (see "Future import sweep" below).

This page summarises what the wiki implies for the app. It was surveyed on 2026-12-17 from the [Houserules & Homebrew](https://ilija-the.github.io/vendrithvault/Admin/Houserules--and--Homebrew), [Ancestries](https://ilija-the.github.io/vendrithvault/Society/Ancestries) and [Campaigns](https://ilija-the.github.io/vendrithvault/Campaigns/Campaigns) pages. None of the campaign pages says which optional house rules a given campaign uses.

> **Owner guidance (2026-12-17):** keep the app general; don't let one setting shape it. The owner's current Vendrith campaign uses **no optional house rules**. The table below is reference material for general features (profiles, optional-rule toggles, free text). It is not a to-do list.

## What it means for the engine and app

| Wiki item | Kind | What the app needs |
|---|---|---|
| **Ancestry rarities** (e.g. Elves *rare*, Gnomes/Dwarves *uncommon*, Kholo *common*); "on hold" and "not implemented" lists | Setting availability | A **campaign profile** that can override rarity and hide content, on top of the enabled books. |
| **Backstory Lore:** one extra Lore agreed with the GM | House rule | A campaign-level grant of an extra Lore choice. |
| **Scaling Lores:** background and backstory Lores are taken as *Additional Lore* and scale at levels 3, 7 and 13 | House rule | A patch: background Lore grants become the Additional Lore feat. Expressible as a homebrew patch pack. |
| **Plentiful Deities:** Vendrith deities grant cleric spells at every rank 1–9 | Deity rule | Homebrew deities with a spell per rank. Needs deity spell lists for all ranks. |
| **Homebrew deities, blessings, Titan worship** | Content | Homebrew deity entity (exists, HB-4) and blessings as boons (HB-4, HB-5). |
| **Downed but not Out:** may give last words on death | House rule | The narrative "last words" boon in HB-5 matches this. |
| **Feats+ Basic Pack, Vendrith Booster Pack** (extra feat slots); **Natural Pack** (every ancestry gets the versatile human heritage + Natural Ambition) | Optional variant rules | Variant "packs" that add feat slots or grants. Pioneer models variants as data, so these should be a small campaign-profile feature. |
| **Guide Books:** item bonuses to relevant downtime activities | Item | Situational item bonus to downtime checks; HB-4 already proves the mechanism. |
| **New feats** (Rushed Setup, Chocolatery, Wired Bomb, This One's Got a Fuse!, Project Reality) | Content | Mostly text plus prerequisites (e.g. *Master in Crafting*). Prerequisites must be checkable. |
| **New items** (Old Sea Dog's Corset, Sun Pendant, Necklace of Miniature Swords, Dainty Umbrella, Crusader Cult Cards, vanberries/fogglefruit) | Content | Once-per-day uses, situational effects. Mostly text plus small effects. |
| **Archetypes** (Crusader: godpowder, firearm crafting, cleric spells; Twin Duo: two linked characters sharing actions and HP) | Content | Crusader is ordinary archetype content. **Twin Duo is unusual:** two bodies sharing one pool of resources. Model it later, probably as one character with a second body. |
| **Magus hybrid study "Shrieking Frailty"** | Subclass | Class-choice homebrew: a new option added to an existing choice (an "extend choice" feature). |
| **Third-party ancestries** (Rabbitfolk, Pnoll, Yroometji, Nashi, G'Mayun) | Content (non-Paizo) | Ordinary homebrew ancestries; currently "on hold" in the setting. |
| **Stamina / Slow Healing / Hero Point variants** | Optional variants | **Simple Stamina** splits HP into HP and Stamina, so live tracking should be able to hold extra resources. Hero-point variants only change how points are used. |
| **Modified Aid, misfire rules, incapacitation tweaks, Weapons Drawn / Guns Loaded** | Roll-time rules | Not sheet-relevant. At most a note in an "active house rules" list. |
| **Crafting tweaks** (setup time, Crafting Lores lowering DCs) | Downtime rules | Out of scope for now. |

## Changes this implies for the plan

1. **Campaign profiles.** Add a per-character (or per-campaign) profile with:
   - enabled books;
   - enabled homebrew packs;
   - rarity overrides and hidden content;
   - variant packs (extra feat slots, extra grants);
   - patch packs (e.g. Scaling Lores);
   - a list of active roll-time house rules shown as notes.

   This extends today's "enabled books" setting.
2. **Patch packs.** Homebrew must be able to *modify* official content (e.g. turn background Lores into Additional Lore), not only add to it. The homebrew format has `clone` + `set`; an in-place patch of official entries is still to be confirmed.
3. **Extend existing choices.** Homebrew must be able to add options to existing choices, such as a new Magus hybrid study or a new deity for clerics.
4. **Extra resources in play state.** Allow extra tracked resources, such as Stamina or per-day item uses.

## Future import sweep

When we do the full import, the most efficient source is probably the wiki's Markdown repository rather than the rendered site. Quartz sites are usually built from a public Git repository; to be confirmed with the owner. Steps:

1. Inventory all mechanical pages.
2. Write each as homebrew source YAML (docs/homebrew-format.md) in a `vendrith` pack.
3. Add a test for each entry that changes numbers.
4. Keep the pack in the owner's library folder, or in a private location. It is the setting authors' content, so it is not committed to this repository unless the owner confirms.
