# 0017: The app shell, saving every change as it is made, and the start-up character

- **Status:** Accepted, 2026-12-18. Amends decisions 3 and 4 of [ADR 0011](0011-play-mode-state-and-theme.md) (build edits are now saved like play edits, and undo covers them) and the note on unsaved build edits in [ADR 0012](0012-campaign-profiles.md).

## Context

The owner's second round of feedback ([ux-direction.md](../ux-direction.md), "Owner feedback, round 2") asked for these changes:

- "users/players shouldn't have to click 'save' all the time - i.e. the app should immediately save all changes", across the whole app;
- an easy way to see and switch whether a character is in the builder or in play, "important enough to be two major and highly visible panes/buttons";
- the campaign profile named near the character's name wherever a character is open;
- "Profiles" renamed to "Campaign profiles", and the Homebrew top-bar item folded into the profile editor;
- a per-character "load this character automatically on app launch";
- "Random character" taken off the Characters page's main row but kept for testing.

Until now, build edits stayed unsaved until **Save** (with **Discard** and a leave prompt), and the wizard wrote nothing until **Finish and save**. Profiles were saved with a button, and notes were saved when a field lost focus. Play edits were already debounced (ADR 0011), and the app reopened the last character it had shown.

## Decision

1. **One header for every open character, with two modes: Build | Play** (the owner's decision, 2026-12-18; [ux-direction.md](../ux-direction.md), "Owner decisions"). Build and Play, and the creation wizard, share `CharacterHeader`.
   - It shows **← Characters**, the name with "Level N · Ancestry Class", and in the middle a large two-way **Build | Play** switch. Each mode has its own colour, Build grape and Play teal; the switch and the header's top edge take it, so the colour alone says which mode is on.
   - **Sheet and Notes are tabs inside Play.** In Play mode a tab row, **Play | Sheet | Notes**, sits on the header's bottom edge; Play is the first and the default.
   - A **Notes** button (a notebook icon) in the header opens Notes from either mode. From Build it switches to Play's Notes tab rather than opening a drawer, so Notes has one place and one layout.
   - Undo, Redo, the save status, the Notes button and a ⋯ menu (start-up, rename, move, history) are on the right. The second row is "Campaign profile <name>": a link to the profile in the editor, with its optional rules as badges, and a line saying what the mode or tab is for.
   - *Superseded first version:* the first implementation had a four-way Build | Sheet | Play | Notes control. The owner chose two modes, so the distinction that matters (choosing versus using the character) is the only top-level one.
2. **Every change is saved as it is made.** There are no Save, Discard or "unsaved" states anywhere.
   - Build edits and play edits are written 0.6 s after the last one (`SAVE_DELAY_MS`). Sheet edits (inventory, coins, modes) are written at once. Notes are written 0.8 s after the last key and on blur. Campaign profile names and house rules are written 0.6 s after the last key. Settings are written at once.
   - The wizard writes the new character when it starts (`new-character.json`). Its name renames the file. **Finish** only flushes and opens the sheet, and **Delete this character…** replaces Cancel.
   - Writes are still atomic, and everything pending is flushed when the window closes or the page hides (ADR 0011).
   - The header shows "✓ Saved", "Saving…" or "Not saved: <reason>". A failed write keeps the change in the engine, so the next save writes it.
3. **History stays useful under autosave.** A debounced build save keeps a `.history` version at most every 5 minutes (`BUILD_HISTORY_INTERVAL_MS`), and a play save at most every 15 minutes. A write made at once (a sheet edit, a rename, a restore) always keeps one. The last 10 versions are kept, as before.
4. **Undo covers build edits.** The engine's session log records every edit, build or play, with the document before and after it, and a label ("Chose Gnome (ancestry)", "Level set to 5", "Renamed to Fizzwick"). A build edit no longer clears the log. Undo and Redo sit in the header for every mode, and the log keeps the last 100 steps. This replaces Discard: a mistaken build edit is taken back with Undo, or with History… → Restore after a restart.
5. **Campaign profile content still asks first.** Content changes are books, homebrew, legacy content and optional rules. On a profile no character uses, they are saved at once. On a profile with characters, they are held in a "Changes not applied yet" bar with **Undo changes** and **Check and apply…**, which runs the impact check (ADR 0012) and then applies the change. Autosave never changes characters' numbers without that report.
6. **Homebrew lives in the campaign profile editor.** The Homebrew page is gone. The profile editor's **Homebrew packs** tab lists the packs the profile allows and, below them, the library's packs: their status and problems, **Reload homebrew**, **Import sample**, and the folder path with a line on how to add a pack. The top bar is **Characters**, **Campaign profiles**, **Settings** and **About & licences**.
7. **The start-up character.**
   - `library.json` version 3 adds an optional `startCharacter`: the file name of the character to open at launch. A version 2 file is upgraded on read and written back.
   - One character at most has it. It is set from the card menu or the header menu, follows a rename and is cleared when the character is deleted.
   - At launch the app opens it **in the mode last used**, and in Play **in the tab last used** (Play's own tab the first time). Both are remembered on the device (`localStorage`: `pf2e-cm.character-mode` and `pf2e-cm.play-view`), not in the library, because they are about how this person was using the app, not about the character. The Characters page's **Play** button also opens Play in the tab last used.
   - A `startCharacter` whose file is missing is reported as an issue, and the app starts on the Characters page.
   - The old implicit "reopen the last character" is removed: without a start-up character, the app starts on the Characters page.
8. **Random character…** moves into a ⋯ menu beside **New character** and **Import**, with a line saying it is mostly for testing. It still works the same, and the e2e uses it.
9. **Help text has one pattern** (`src/ui/help.tsx`): a short line under a title, and an (i) that opens a few more sentences. The texts are ours and live in one module.
10. **Badges centre their capitals.** Mantine centres a badge's line box, and the system UI fonts' ascent and descent are uneven, so all-caps labels sat about 1 px high. `.mantine-Badge-label` uses `text-box-trim: trim-both; text-box-edge: cap alphabetic`, which trims the line box to the capitals. Engines without text-box support (older WebKitGTK) keep Mantine's layout.

## Consequences

- A crash loses at most the last 0.6 s of any edit. Leaving a page never asks anything.
- There is no "throw away this session's build changes" button. Undo (this session) and History… → Restore (any time) cover it, and the 5-minute build history interval keeps restore points during a long levelling session.
- The wizard's character is in the library from its first step, so an abandoned wizard leaves a character, shown as **Continue new character** and deletable like any other.
- `character.packs` is still written when the character's file is next saved, not when its profile changes.
- `library.json` v3 can't be read by older versions of the app, which refuse a newer version rather than overwrite it.
- The e2e drivers no longer click Save. They wait for the header's save status and switch with the header's Build | Play switch and Play's tabs (`switchMode` in `e2e/harness.mjs`).
