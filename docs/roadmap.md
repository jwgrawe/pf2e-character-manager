# Roadmap

Effort figures are rough judgement in "agent-days": one focused day of AI agent work, including verification. The engine foundation is Pioneer ([ADR 0005](decisions/0005-engine-foundation.md)).

| Phase | Scope | Exit criterion |
|---|---|---|
| **0. R&D spikes** *(done)* | Hands-on tests of Pioneer and OCF (tests, correctness against Pathbuilder exports and Foundry pregens, homebrew test cases); a Tauri 2 toolchain spike and Windows build path | ADR 0005 accepted |
| **1. Engine and workspace** *(in progress)* | Vendored Pioneer engine as Bun workspaces (done); fix [engine backlog](engine-backlog.md) bugs E1–E7 and features F1–F3; golden-character tests; homebrew test cases HB-1 to HB-5 as automated tests | Golden characters match; HB-1 to HB-5 pass |
| **2. Content pipeline** | Foundry → our-format converter pinned to a release; overlays for known gaps (spellcasting tables, spell grants, archetypes); licence metadata and notices | Every Remaster class and ancestry builds to level 20 without errors |
| **3. Desktop app: roster and builder** *(started: shell, library, list, sheet with breakdowns, About; see [desktop.md](desktop.md))* | Tauri shell; library folder; character list; creation flow; level-up; choices; inventory and Bulk; sheet with breakdowns | The owner can rebuild their level-3 character |
| **4. Live tracking** | HP and temp HP, conditions, spell slots, focus and hero points, daily preparations (including item modes) | Usable during a session |
| **5. Homebrew editor** | Form-based editor for feats, items, spells, ancestries, heritages, backgrounds and deities; clone-and-modify; live preview; pack export/import | HB-1 to HB-5 authored entirely in the UI |
| **6. Breadth and polish** | Legacy module; deities, companions, familiars; Windows installer via CI; macOS/Linux builds; optional Pathbuilder import; optional Markdown export | Ongoing |
