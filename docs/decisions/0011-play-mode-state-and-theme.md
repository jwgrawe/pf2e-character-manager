# 0011: Play mode, play-state saving, undo and the theme

- **Status:** Accepted, 2026-12-17. Decisions 3 and 4 amended by [ADR 0017](0017-app-shell-autosave.md): build edits are saved like play edits (build history at most every 5 minutes), and undo covers build edits too (the last 100 steps); the note below on unsaved build edits no longer applies.

## Context

Phase 4 adds live tracking: Hit Points, conditions, slots, points and uses change many times during a session. The owner asked for:

- playing a character to be separate from building it ([ux-direction.md](../ux-direction.md));
- the numbers a session needs to be visible without scrolling;
- a dark theme, on by default.

Pioneer's character file already holds the play state (`play`), and its `PlayService` applies play commands with the rules: damage through immunities, weaknesses and resistances, dying, recovery checks, slots, Rest and daily preparations. The engine runs in a worker. Each character file save keeps a history version, and only the last 10 are kept.

## Decision

1. **Play is a view of its own.** The sheet page has a **Sheet | Play** switch, and the choice is remembered. Play mode only tracks state; it never changes the build. Building and levelling stay on the build page.
2. **The engine owns play state.** Every play action is a `PlayService` command sent to the worker. The UI shows the refusal when the engine refuses an action, and the store keeps no copy of the play state. View models (`play-view.ts`) work out what the UI needs:
   - the maxima;
   - which slot count a cast spends, by rank and pool;
   - condition effects, grouped by the statistics they change.
3. **Saving.**
   - Play edits are written 0.6 s after the last one (debounced).
   - The window's close request and the page's `pagehide` flush pending writes. This needs `core:window:allow-destroy` to close the window afterwards.
   - A play save keeps a history version at most every 15 minutes, so a session's hundreds of edits don't push the build versions out of the last 10. Build saves still keep one version each.
4. **Undo and redo** use document snapshots. Each play action keeps the character as it was before, up to 50 steps, in memory for the session. A build edit clears them, because a snapshot would undo the build edit as well. The action log is the list of those steps.
5. **Theme.**
   - The theme is an app setting kept by the webview (`localStorage`), not part of a character or the library.
   - The choices are Dark, Light or Follow system, and Dark is the default. `index.html` starts in dark, so there is no light flash before React runs.
   - Styles use Mantine's scheme-aware CSS variables only.

## Consequences

- A crash loses at most the last 0.6 s of play edits. A history version from at most 15 minutes ago is on disk.
- Undo doesn't survive a restart. The restore point after that is the history (**History… → Restore**).
- Prepared slots are counted per rank and pool. The file doesn't record which prepared spell was expended. Tracking that needs a domain change.
- A play save writes the whole character file. Any unsaved build edits are written with it, and Play mode warns about them.
