# 0003: Official content converted from Foundry VTT pf2e data

- **Status:** Accepted, 2026-12-17

## Context

The candidate datasets were compared by measurement (see `docs/research/02-build-path/dataset_comparison.md`).

- **Foundry VTT pf2e packs** (as of v8.7.2, Nov 2026):
  - About 12,500 Remaster character entries, with frequent versioned releases.
  - Every entry carries a `publication {title, license, remaster}` block.
  - Mechanics are encoded as Rule Elements (about 31% of items) plus structured fields: class proficiencies in `subfeatures`, ancestry boosts, item and spell fields.
  - It is the most current dataset; for example, Feybound has 252 entries vs 67 in Wanderer's Guide.
- **Wanderer's Guide `data.sql`:** about equal on older Remaster books, less current on new ones, and largely derived from Foundry. Its hand-written operations are effectively GPL, and situational bonuses are text only.
- **Open Character Format `orc-2e`:** clean ORC data, but only Player Core 1/2 and GM Core.
- **Archives of Nethys:** an undocumented search endpoint with no stated reuse terms. Reference links only.

## Decision

- Official content is produced by a **converter** that reads a **pinned Foundry pf2e release**, keeps the publication metadata, and writes our own content format.
- Rule Elements the engine does not support are kept as raw passthrough and flagged "not automated".
- Legacy content comes from Foundry's separate "PF2e Legacy Content" module, as an optional pack.

## Consequences

- **Converter scope:**
  - Foundry markup: `@UUID`, `@Check`, `@Damage`, `@Template`, `[[/r]]`, `[[/act]]`.
  - Localisation keys from `en.json`, `re-en.json` and `action-en.json`.
  - Formula strings and name-based links.
- **Gaps to fill by hand-maintained overlays:**
  - spellcasting tradition and slot tables;
  - spells granted by bloodlines, domains and similar;
  - archetype membership;
  - Runesmith runes;
  - prerequisites, which are free text in Foundry.
- **Updates:** content is refreshed by bumping the pinned release and re-running the converter. Hand fixes live in overlays, not in edited output.
