# 0004: Build our own app rather than fork Wanderer's Guide

- **Status:** Accepted, 2026-12-17

## Context

Wanderer's Guide (WG) is GPL-3.0. Its self-hosted Docker stack was tested at runtime (`docs/research/02-build-path/wg_runtime_test.md`).

**What worked:**
- Its homebrew editor works, and homebrew changes the sheet.
- A database flag removes the Patreon gate.

**What didn't:**
- The stack is heavy: 8 containers, about 1.3 GB of RAM and about 5 GB of disk.
- The documented database init script is currently broken on a clean install.
- Homebrew cannot be exported to files.
- Situational bonuses are display-only, and there are no formulas.
- Variable names are typed raw, and typos fail silently.

A local-only fork was estimated at about 7–11 agent-days, but it would be GPL and would inherit these design limits plus heavy upstream churn.

## Decision

Build a new MIT-licensed app (ADR 0001–0003). WG is a design and UX reference only, and a development-time cross-check for content gaps. No WG code or data ships.

## Consequences

More work up front than a fork. It is mitigated by reusing permissively licensed engines (see ADR 0005) and Foundry's data.
