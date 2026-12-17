# 0006: Bun workspaces, layout and tooling

- **Status:** Accepted, 2026-12-17

## Context

- **Test runner:** the vendored Pioneer libraries use `bun:test` (about 640 test files). They already run unchanged as Bun workspaces.
- **Windows:** Bun supports Windows natively.
- **Tauri:** it works with any package manager.

## Decision

- **Runtime and package manager:** Bun ≥ 1.4, pinned through `packageManager`. Repository layout:
  - `packages/shared/*`: kernel and utilities.
  - `packages/rules/*`: core, sdk, formula, predicate, dice, rule-elements, grants, engine, catalog.
  - `packages/character/*`: the domain model (builder, inventory, play state) and application services.
  - `packages/interop/*`: Foundry and Pathbuilder importers and the Pioneer format.
  - `content/`: the committed content packs, with `NOTICE.md`.
  - `tools/content-import/`: the Foundry import tool.
  - `apps/desktop/`: the Tauri 2 + React app ([ADR 0007](0007-desktop-app-architecture.md), [docs/desktop.md](../desktop.md)).
- **Commands:**
  - `bun run typecheck` runs `tsc`;
  - `bun run test` runs `bun test`;
  - `bun run check` runs both.
- **Package scope:** the inherited `@pioneer/*` names are kept for now to avoid churn. They may be renamed in one sweep later.

## Consequences

- **Speed:** the full test suite takes about 2.5 minutes and the typecheck about 20 s.
- **Test runner:** Vitest stays available for packages that need it, such as React component tests.
