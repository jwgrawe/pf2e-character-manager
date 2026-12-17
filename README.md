# PF2e Character Manager

A free, offline desktop app for building and managing **Pathfinder Second Edition (Remastered)** player characters, with first-class support for **homebrew content whose mechanics affect the calculated numbers**.

> **Status: pre-alpha.** The engine is vendored and a first desktop app exists (library folder, character list, sheet with breakdowns); there is no builder yet. See [the roadmap](docs/roadmap.md) and [decision records](docs/decisions/).

## Goals

- **Build and level characters** (ancestry, heritage, background, class, feats, spells, gear) with correct Remaster math: attribute modifiers and partial boosts, proficiencies, typed bonus stacking, AC, saves, skills, DCs, Strikes, HP, Bulk.
- **Manage several characters** at once, stored as plain files in a folder you choose, easy to back up.
- **Homebrew without paywalls:** create feats, items, spells, ancestries, heritages, backgrounds, deities and more, with mechanics that feed into the sheet. Homebrew is just another content pack and can be exported and shared as a file.
- **Broad official content:** Remaster first and foremost, covering as many books as reasonably possible. Pre-Remaster ("legacy") content is planned as an optional module.
- **Use at the table:** basic live tracking of HP, conditions, spell slots, focus points and hero points.
- **Transparent numbers:** every value shows a breakdown of where it comes from.

## Planned stack

- TypeScript throughout: a pure rules engine, a content pipeline and a React UI.
- Rules engine and content pipeline forked from [Pioneer](https://github.com/DavidDudson/pioneer) (MIT); see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- Bun workspaces. `bun install --ignore-scripts`, then `bun run check`.
- [Tauri 2](https://v2.tauri.app/) desktop shell. Windows is the primary target, with macOS and Linux supported where it is cheap to do so.
- Official content converted from the open data of the [Foundry VTT pf2e system](https://github.com/foundryvtt/pf2e).

See [docs/decisions](docs/decisions/) for the reasoning.

## Licensing

- **Code:** MIT. See [LICENSE](LICENSE).
- **Game content** is *not* covered by the MIT licence. Pathfinder rules content is used under the ORC License (Remaster) and OGL 1.0a (legacy), and Paizo setting material under Paizo's Community Use Policy. See [CONTENT-LICENSES.md](CONTENT-LICENSES.md).

This is an unofficial fan project, not affiliated with or endorsed by Paizo Inc.

## Documentation

- [Requirements](docs/requirements.md): what the app must do, and the decisions made so far.
- [Homebrew test cases](docs/homebrew-test-cases.md): real homebrew the engine must express.
- [Decision records](docs/decisions/)
- [Roadmap](docs/roadmap.md)
- [Desktop app](docs/desktop.md): running and building it, on Windows too.
- [Research](docs/research/): landscape survey, data sources, licensing, engine evaluations.
