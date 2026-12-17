# Roadmap

Effort figures are rough judgement in "agent-days": one focused day of AI agent work, including verification. The engine foundation is Pioneer ([ADR 0005](decisions/0005-engine-foundation.md)).

| Phase | Scope | Exit criterion |
|---|---|---|
| **0. R&D spikes** *(done)* | Hands-on tests of Pioneer and OCF (tests, correctness against Pathbuilder exports and Foundry pregens, homebrew test cases); a Tauri 2 toolchain spike and Windows build path | ADR 0005 accepted |
| **1. Engine and workspace** *(in progress)* | Vendored Pioneer engine as Bun workspaces (done); fix [engine backlog](engine-backlog.md) bugs E1–E7 and features F1–F3; golden-character tests; homebrew test cases HB-1 to HB-5 as automated tests | Golden characters match; HB-1 to HB-5 pass |
| **2. Content pipeline** | Foundry → our-format converter pinned to a release; overlays for known gaps (spellcasting tables, spell grants, archetypes); licence metadata and notices | Every Remaster class and ancestry builds to level 20 without errors |
| **3. Desktop app: roster and builder** *(feature-complete except alternate ancestry boosts; see [desktop.md](desktop.md))* | Tauri shell; library folder; character list; creation flow; level-up; choices; inventory and Bulk; sheet with breakdowns | The owner can rebuild their level-3 character |
| **4. Live tracking** | HP and temp HP, conditions, spell slots, focus and hero points, daily preparations (including item modes) | Usable during a session |
| **5. Homebrew editor** | Form-based editor for feats, items, spells, ancestries, heritages, backgrounds and deities; clone-and-modify; live preview; pack export/import | HB-1 to HB-5 authored entirely in the UI |
| **6. Breadth and polish** | Legacy module; deities, companions, familiars; Windows installer via CI; macOS/Linux builds; optional Pathbuilder import; optional Markdown export | Ongoing |

### Phase 3 status

| Item | Status |
|---|---|
| Shell, library folder, character list, sheet with breakdowns, About & licences | Done |
| Creation wizard: ancestry → heritage → background → class → attributes → skills → feats → spells → equipment (15 gp) → details, with a live sheet | Done |
| Attribute boosts: partial boosts and voluntary flaws | Done |
| Alternate ancestry boosts | **Open.** Needs an additive change to the character domain (`attribute-boosts.ts`) |
| Level-up 2–20: feats, skill increases, boosts at 5/10/15/20, class feature choices, prepared spells; editing earlier picks with "needs re-selection" | Done |
| Character management: rename, duplicate, delete with confirmation; atomic saves; the last 10 versions kept in `characters/.history/` | Done. There is no UI to restore a version yet |
| Homebrew in the library: compiled packs and YAML/JSON sources compiled on load; problems shown as file › entry › path; enabled per character; Reload; shipped sample; saving homebrew embedded in an imported file | Done |
| Inventory on the sheet: add, remove, carry, invest (limit 10), Bulk and encumbrance, coins; item and build modes | Done |
| Exit criterion: the owner rebuilds their level-3 character | Waiting on the owner |
