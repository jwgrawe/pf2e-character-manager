# Wanderer's Guide (WG): self-hosted runtime test

Date: 2026-12-17. Clone: `/tmp/wgrun` (github.com/wanderers-guide/wanderers-guide @ `84abdf1`, committed 2026-12-16).
Environment: Linux cloud container, 4 CPU / 15 GB RAM, Docker 29.9.3 + Compose v5.7.1, outbound HTTPS only via an intercepting egress proxy.
Screenshots: `wg_screens/` (1400×900, deviceScaleFactor 1). The UI was driven with Playwright scripts in `/tmp/wgtools/`.

Legend: **[V]** = verified at runtime, **[C]** = read from code/docs, not exercised at runtime, **[S]** = only a problem in this sandbox.

---

## 1. Bring-up log (total ≈ 20 min wall-clock to a working app, of which ~2 min frontend build)

| # | Step | Result | Workaround |
|---|---|---|---|
| 1 | `dockerd &` | [V] Started fine with default overlayfs/containerd snapshotter. | none |
| 2 | `docker pull` from Docker Hub | [S] `429 Too Many Requests` from registry-1.docker.io (anonymous rate limit on shared egress IP, not a proxy denial). | Added `/etc/docker/daemon.json` `{"registry-mirrors":["https://mirror.gcr.io"]}` and restarted dockerd. Parallel `compose pull` still hit 429 on the mirror, so I pulled images one at a time with retries. All images pulled. |
| 3 | `cp .env.docker.example .env` | [V] The example ships a **pre-matched JWT_SECRET / ANON_KEY / SERVICE_ROLE_KEY set** marked "local dev only", so steps 2–3 of the docs (generate secret, sign JWTs) are **optional** for localhost use. I only set POSTGRES_PASSWORD. | none |
| 4 | `docker compose build frontend` (node:22-alpine, `npm ci`, vite build) | [S] `npm ci` inside the build failed with SELF_SIGNED_CERT_IN_CHAIN because of the TLS-intercepting proxy. | Copied the proxy CA into the build context and set `NODE_EXTRA_CA_CERTS` in the Dockerfile; `build.network: host` via `docker-compose.override.yml`. The build then took about 2 min. (On a normal PC: not needed.) |
| 5 | `docker compose up -d` | [V] db, kong, auth, rest, storage, meta and frontend came up healthy. `functions` crash-looped. | see 6 |
| 6 | `functions` (supabase/edge-runtime) | [S] On boot it **downloads Deno deps from deno.land / esm.sh at runtime** and couldn't reach them from the bridge network. | A small TCP relay from the compose-network gateway (172.18.0.1:34404) to the local proxy, plus `HTTPS_PROXY` + `DENO_CERT` env on the functions service (override file). After that it booted. **[V] Real-world implication:** the edge-functions container needs internet at first start or after recreation. A plain `restart` reused the cached deps (0 downloads). |
| 7 | `./data/create-db-docker.sh` | **[V] FAILS on a clean DB (upstream bug, not sandbox-specific).** Schema and data loaded fine (~15 s), but the migration replay stops at `20260927250000_treasure_vault_dragonprism_links.sql` with `ERROR: Treasure Vault catalog/display successor is partial or unreviewed`. The script has `set -e`, so it exits (code 3) and **all later migrations are skipped**. | Re-ran the remaining 86 migrations one by one, continuing past failures. 42 failed with the same kind of content-integrity guard (Treasure Vault ×40, Tech Core spells ×2, shared ancestries ×1). The rest applied, including the Patreon/auth/schema ones. The core rules content (Player Core etc.) was present and worked. Some Treasure Vault item fixes are missing in this install. |
| 8 | Open http://localhost:3000 | [V] Loaded. Register via email/password worked (auto-confirm on). The signup trigger created the `public_user` row. | none |

Containers: **8 running** (frontend/nginx, kong, gotrue, postgrest, storage-api, postgres-meta, edge-runtime, postgres). Studio is optional and was not started.

### Resource usage [V]
- RAM (idle, after use): ≈ **1.3 GB** total (edge-runtime 478 MB, kong 371 MB, postgres 268 MB, postgrest 98 MB, meta 50 MB, storage 50 MB, gotrue 10 MB, nginx 4 MB).
- Images: **≈ 5.4 GB** (supabase/postgres alone 3.3 GB; storage-api 723 MB; edge-runtime 509 MB; postgres-meta 467 MB). `/var/lib/docker` grew to 12 GB including 2.1 GB build cache and the node:22 build image.
- DB volume: 563 MB (Postgres DB 166 MB logical). Repo clone 385 MB.
- CPU: negligible when idle. The frontend build peaks for about 1–2 min.

### Practicality for a non-technical user (assessment)
- Needs Docker Desktop (Windows/macOS: WSL2/VM, about 2 GB+ RAM reserved), roughly 8–12 GB of disk, a terminal, `git clone`, `cp .env`, `docker compose up`, then a bash script (`create-db-docker.sh`), which on Windows needs Git-Bash/WSL.
- **As of this commit the documented DB-init script fails on a fresh install**, so the user would have to apply migrations by hand (a psql loop, as here) or know to ignore the failure. Not friendly.
- Becoming "patron" for homebrew requires a manual SQL `UPDATE public_user SET is_developer=true` (or Studio). That's easy for us to script, but it isn't in the docs.
- Upgrading means pulling new commits and replaying new migrations against an existing DB by hand ("Things you'll have to do yourself"). Content-integrity migrations like the ones that failed here make that fragile.
- Verdict: workable for a technical user and scriptable into a one-click wrapper. As shipped, it is not something to hand to a non-technical user.

---

## 2. Account, developer flag, paywall [V]
- Before the flag: Homebrew → My Creations shows **"Patron Only – This feature is only available to Wanderer-tier patrons!"** (screens 03/04).
- `UPDATE public_user SET is_developer=true` → after reload, **Create Bundle** and **Import from Custom Pack** appear (05).
- The character cap lifted: 7 characters were created with the flag set (54). This is enforced server-side in `create-character` (CHARACTER_SLOT_CAP=6, bypassed by `hasPatreonAccess(...,2)` which accepts `is_developer`). I didn't run the negative test (7th character without the flag); per the code it would be refused.

---

## 3. Homebrew authored through the UI and its effect on a level-1 Remaster character [V]

Bundle "Campaign Homebrew Test" (content_source 930, **unpublished**). It was enabled on the character via Builder → Home → **Homebrew** tab toggle (28/29). Character: Human / HB Temple Scribe / Fighter (Player Core), level 1, no attribute boosts allocated (all +0) so that the deltas are easy to read.

| Homebrew entity | How authored | Operations stored | Sheet effect (baseline → after) |
|---|---|---|---|
| Feat **HB Guarded Stance** (lvl 1, trait Human → appears in the Human ancestry-feat slot) | Create Feat form + 2 ops | `addBonusToValue AC_BONUS +1 circumstance`; `adjValue MAX_HEALTH_BONUS +5` | **AC 13 → 14** (breakdown `14 = 10 + 3 + 0 + 0 + 1`, screen 53); **Max HP 18 → 23** (current HP stays 18 until rest/edited) |
| Feat **HB Arcane Dabbler** (lvl 1, trait Fighter → Fighter class-feat slot) | 3 ops incl. a nested Selection | `adjValue SKILL_ARCANA → T`; `select` FILTERED ADJ_VALUE group SKILL value T (title "Select a Skill (HB Arcane Dabbler)"); `addBonusToValue SKILL_STEALTH +1` (untyped) | **Arcana U+0 → T+3**. The builder showed a **new nested choice** (screen 43) listing all skills with current ranks; Arcana was greyed out because it was already trained. I picked Athletics, so **Athletics U → T+3**. **Stealth +0 → +1** |
| Heritage **HB Starborn** (trait Human → listed under "Ancestry Heritages" for Human) | Create Heritage + 2 ops | `adjValue SPEED +5`; `adjValue RESISTANCES "cold, 2"` | **Speed 25 → 30 ft**. **Resistances: Cold 2** shown (46) |
| Background **HB Temple Scribe** | **Cloned** official Player Core *Acolyte* via "Import Background" (creates "(Copy) Acolyte" with all ops), then renamed it and changed `SKILL_RELIGION → SKILL_OCCULTISM` | Kept: attribute-boost selections (Int/Wis + free), Give Feat *Student of the Canon*, createValue Scribing Lore T | **Occultism T+3**, Religion stays U, Scribing Lore T+3, boost choices offered |
| Item **HB Cloak of Shadows** (lvl 1, Invested+Magical, worn) | Create Item + 1 op | `addBonusToValue SKILL_STEALTH +1 item` | Not invested: Stealth +1. **After "Invest": Stealth +2** (breakdown `+2 = 0+0+0+1+1`, screen 52) |
| Item **HB Moonblade** (Weapon group; 1d8 slashing, martial, sword, finesse, +1 potency rune) | Create Item, Weapon accordion + Runes accordion (no ops needed) | meta_data.damage/category/group/runes | Shown in inventory and attacks as **+6, 1d8 S** (expert martial +5, +1 potency) with Finesse/Magical traits (49–51) |

All homebrew content showed up in the normal builder pickers next to official content, filtered correctly by trait and level.

### UX gotchas observed [V]
1. **Changing the variable name on an existing Adjust Value op silently resets its value to "U" (untrained).** My first edit of the cloned background therefore saved `SKILL_OCCULTISM: U`, which did nothing. I had to re-select "T" (screen 23b). Easy to miss.
2. The variable field is a free-text **autocomplete**. A typo creates an unknown variable, and per the docs "the engine fails silently on unknown variable names".
3. Add Bonus "Bonus Amount" is saved as a **string** (`"1"`) because the editor's numeric check (`lodash.isNumber(e.target.value)`) never matches. It still calculated correctly.
4. The bundle's own entity list didn't refresh after creating an entity in the same modal session ("No records found!"). The entities appeared after reopening.
5. Bonus type is a free-text field ("circumstance", "item", "status", blank = untyped). A misspelling would break stacking.
6. Creating a bundle immediately creates a DB row named "New Bundle" before you've entered anything.

---

## 4. Authoring-UX assessment

**Visual operations editor: yes [V].** Each entity form has an "Operations" section with "+ Add Operation" (screens 10–14, 25). Available op types [V]: Selection, Conditional, Adjust Value, Add Bonus to Value, Give Feat, Give Language, Give Spell, Give Spell Slots, Define Casting Source, Give Sense, Give Physical Feature, Give Item, Give Trait, Give Heritage, Give Mode, Give Other Class Feature, Create Value, Override Value, Bind Value, Inject Select Option, Inject Text, Send Notification. Each op has a structured sub-form: segmented U/T/E/M/L/+1/−1 for proficiencies, number inputs, nested op lists for Selection/Conditional, and a content picker for Give Feat etc. Variable names are still raw identifiers (`SKILL_ARCANA`, `AC_BONUS`, `MAX_HEALTH_BONUS`), so you have to know them. There are about 166 built-in variables plus custom ones.

**Entity types that can be homebrewed [V – all listed as tabs in the bundle editor, 07]:** Actions, Feats, Items, Spells, Traits, Languages, Creatures, Ancestries, Heritages, Senses, Physical Features, Backgrounds, Classes, Class Features, Archetypes, Versatile Heritages, Class Archetypes, Modes. I exercised Feats, Items (worn + weapon), Heritages and Backgrounds. Ancestries, Classes, Spells and the rest were not exercised.

**Clone/modify official content: yes [V].** Each tab has an "Import <Type>" menu item. It searches all content and copies the record into your bundle as "(Copy) X", operations included (Acolyte test). Per-record "…" menu also has Copy/Delete [C].

**Export/import as files:**
- **No bundle export to a file in the UI [C – no export code for content sources/bundles found].** Homebrew lives only in Postgres. Backing it up means `pg_dump` or the REST/edge-function API (an OpenAPI spec is in `docs/api-reference/openapi.json`).
- **"Import from Custom Pack"** [C] imports a **Pathbuilder 2e custom-pack JSON** (classes, feats, spells, items, …). Reading `pathbuilder-custom-packs.ts` shows it mostly imports names, descriptions and traits, and generates class-feat-slot selections. **Imported entries generally carry no mechanical operations** (`operations: []`), so the mechanics have to be re-authored. Not exercised at runtime.
- **Copy/Paste Operations** buttons on every op list [V present, C behaviour]: copy the op list as JSON to the clipboard and paste it into another entity. This is a crude way to move mechanics around.
- **Characters** can be exported as JSON (v4, includes calculated values) and imported from JSON / GUIDECHAR / Pathbuilder [C; buttons seen on Characters page].
- A per-character **"Custom Item"** button exists in the sheet's Add Item dialog [V present, not exercised]. It may allow one-off items without a bundle.

**Mechanics that can't be expressed, or are awkward [mostly C, from the op catalogue and docs]:**
- **Situational/combat-state bonuses** (e.g. "+1 to AC while adjacent to an ally", "after you Stride") can't be evaluated automatically. Conditionals test only character-state variables (level, proficiency, lists, booleans). The workarounds are (a) `addBonusToValue` with `value: null` + text, displayed as a note under the stat, or (b) a **Mode** (a sheet toggle, like stances) whose ops apply only while toggled on.
- No formula/expression language (e.g. "bonus = half level", "equal to your Int modifier"). Values are literals; level scaling is done with conditional ladders on `LEVEL` (that's how official *Additional Lore* is built). `bindValue` offers some variable-to-variable linkage [C].
- Damage riders, triggered/reactive effects, per-strike effects and action economy aren't computed. They stay as text (weapon "Extra Damage"/"Extra Attack Bonus" fields exist for items).
- Typed-bonus stacking rules are built in and documented [C]. Only the trivial non-stacking case was observed, since there was only one bonus of each type.

---

## 5. Bottom line
- **Does it run end to end? Yes, with fixes.** The sandbox needed registry/CA/proxy workarounds. The **DB-init script itself is broken for a fresh install at this commit** (42 content migrations fail their own guards). After a manual migration loop the app was fully usable.
- **Can a user author homebrew whose mechanics change the numbers? Yes, verified.** Feats (AC circumstance bonus, +HP, fixed skill training, choice-of-skill training, untyped skill bonus), a heritage (speed, resistance), a cloned-and-edited background, an invested worn item (item bonus to Stealth, applied only when invested) and a custom weapon (dice/runes → attack +6, 1d8 S) all calculated correctly on a level-1 Remaster Fighter.
- **Paywall bypass for self-hosting:** one SQL update (`is_developer=true`) unlocks homebrew and the character cap. Server-side checks honour it.
- **Weak spots:** heavy stack (8 containers, about 1.3 GB RAM, about 5–12 GB disk), a fragile setup and upgrade path, no homebrew file export, raw variable names in the editor, silent failure on typos, and no automation of situational/combat-conditional modifiers beyond toggleable Modes.

## 6. State left behind
- `/tmp/wgrun`: clone with sandbox-only edits (`frontend/Dockerfile` CA lines, `frontend/sandbox-ca.crt`, `docker-compose.override.yml`).
- `docker compose down` was run (containers removed). The **volumes `db-data`/`storage-data` were kept**, so `docker compose up -d` brings back the test account (<local test account> / <redacted>) and homebrew. Images are still cached. dockerd is still running.
- `/tmp/wgtools`: Playwright step scripts, the relay script and the CA copy.
