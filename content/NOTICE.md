# Notice: third-party content

PF2e Character Manager's **code** is MIT-licensed (see [LICENSE](../LICENSE)).
Pathfinder **content** is not ours and is used under the terms below.

> This notice was inherited from [Pioneer](https://github.com/DavidDudson/pioneer),
> whose content packs this project vendors and maintains (see
> [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md)). Where the sections below
> say "Pioneer", they describe how that upstream project produced the packs.
> The same terms apply to PF2e Character Manager.

## Paizo Community Use Policy

PF2e Character Manager uses trademarks and/or copyrights owned by Paizo Inc., used under
Paizo's Community Use Policy
([paizo.com/licenses/communityuse](https://paizo.com/licenses/communityuse)).
We are expressly prohibited from charging you to use or access this content.
PF2e Character Manager is not published, endorsed, or specifically approved by Paizo. For
more information about Paizo Inc. and Paizo products, visit
[paizo.com](https://paizo.com).

### What the policy means for this repo

- **Free, always.** No paywalls, paid tiers, sign-up or email gates for
  anything that contains Paizo material. Donations and sponsorships are
  allowed; charging for access is not, and any commercial use beyond the
  policy terminates permission.
- **Show the notice.** The statement above must appear, legibly, wherever the
  content does. The web app renders it in the footer of every page.
- **No trade dress or logos.** Don't make Pioneer look like an official Paizo
  product, and don't use or modify Paizo logos.
- **No restricted material.** Paizo artwork, maps, Pathfinder comics and
  Planet Stories excerpts are excluded unless the Community Use Package
  provides them. No adult or offensive content using Paizo IP.
- **Credit authors and artists** where the policy's material requires it.
- **Revocable.** Paizo can withdraw permission at any time; if it does, the
  affected content must be removed.

## ORC License (remastered mechanics and rules text)

The remastered rules (Player Core, GM Core, Monster Core, and later books) are
published under the [ORC License](https://paizo.com/orclicense), which covers
their game mechanics and rules text but not Reserved Material (trade dress,
art, and the setting names Paizo reserves). The ORC Notice, attribution notice, Reserved Material and
Expressly Designated Licensed Material statements are in [licenses/ORC.md](licenses/ORC.md). Content packs declare their licence
in their manifest (`ContentLicense.Orc`, `PaizoCommunityUse` or `Homebrew`).
ORC packs include rules text, shown with attribution to the source book. Every
entry carries a source reference: book and page, an Archives of Nethys URL, or
both.

## Open Game License (pre-remaster books)

A few things the remastered books still point at, such as the Goloma ancestry, exist only in pre-remaster books
published under the [Open Game License
1.0a](licenses/OGL-1.0a.md). Pioneer imports those
books whole (`mwangi-expanse`, `secrets-of-magic`, `rage-of-elements`, `character-guide`, `impossible-lands`,
`ancestry-guide`, `book-of-the-dead`, `knights-of-lastwall`, `absalom-city-of-lost-omens`, `the-grand-bazaar`,
`gamemastery-guide`, `dark-archive`, `bestiary-1`, `bestiary-2`, `bestiary-3`)
and declares them `OGL` in the book registry and pack manifest. Only Open Game Content is used; Product Identity is
not. The full licence text and its Section 15 list are in [licenses/OGL-1.0a.md](licenses/OGL-1.0a.md). Flagging a book `legacy: whole` in
the book registry means adding its Section 15 notice there too.

A few items in an ORC book are still Open Game Content, reprinted from a pre-remaster work: Treasure Vault's Atlatl,
Authorized, Buckle Armor, Purloining Cloak, Spraysling, Taw Launcher and Three-Section Naginata, and Guns & Gears'
Chain Reaction, Unbelievable Luck, Unexpected Sharpshooter Dedication (with the Unexpected Sharpshooter archetype
page built from it), Repeating Crossbow, Repeating Heavy Crossbow and their magazines, which Foundry marks `OGL`.
Player Core 2's Beastmaster Trance is one too: its text is the pre-remaster Advanced Player's Guide wording (the Player
Core 2 printing, page 189, words it differently), kept as Open Game Content under that book's Section 15 notice and
carrying `license: OGL` on its entry. It is listed in `OGL_REPRINTS`
(`libs/interop/foundry/src/ogl-entries.ts`), so an import reads the one Foundry document into both the Advanced
Player's Guide pack and Player Core 2.
They stay in the book's ORC pack, each entry carrying `license: OGL`, and are listed in `OGL_ENTRIES`
(`libs/interop/foundry/src/ogl-entries.ts`). The same holds for the rest of those two books' pre-remaster printings that
the remaster did not reprint: 22 more Treasure Vault entries and 25 more Guns & Gears entries, read from the legacy
Foundry release (`legacyPin`) and listed in `OGL_ENTRIES` too.

Eleven more are printed only in a pre-remaster book: Vital Luminance and Brawling Focus (Core Rulebook), Eye for Numbers,
Quick Change, Gorilla Stance, Gorilla Pound, Shadow Magic, Additional Shadow Magic, Shadow Illusion and Shadow Power
(Advanced Player Guide) and Verdant Sprout (Pathfinder #151: The Show Must Go On). Each book is registered as
`core-rulebook`, `advanced-players-guide` or `the-show-must-go-on`, OGL and not remaster, with a pack that holds
only those listed items (`legacy: listed` in the book registry). Adding an item means adding the Section 15 notice of
its work to the Legal page too.

All Open Game Content in the packs is legacy: an entry whose licence (its own, else its pack's) is `OGL`
(`isLegacyLicense`).

## Foundry pf2e system data

Official content packs are imported once from the data in the
[Foundry VTT pf2e system](https://github.com/foundryvtt/pf2e), whose code is
Apache-2.0. Foundry uses Paizo material under its own partnership agreement
with Paizo, which does not extend to Pioneer: Pioneer takes only the
remastered rules content, under the ORC License, and relies on the Community
Use Policy for everything else.

The ORC attribution notice on the Legal page carries every upstream credit in
Foundry's `static/licenses/ORCLicense.md`, plus any book Pioneer imports that
the file omits.

All official content in Pioneer is derived from that data: each pack is
imported once from a recorded Foundry release, then corrected and enriched by
Pioneer contributors (ADR-0031). The app's public Legal page, linked from every
page footer, states this, links the Foundry release each pack was imported
from, and offers the content caches for download without an account.

| Pack                           | Imported from                                                                              |
| ------------------------------ | ------------------------------------------------------------------------------------------ |
| `player-core`                  | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `player-core-2`                | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `divine-mysteries`             | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `howl-of-the-wild`             | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `war-of-immortals`             | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `gm-core`                      | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `monster-core`                 | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `monster-core-2`               | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `npc-core`                     | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `treasure-vault`               | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `mwangi-expanse`               | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `secrets-of-magic`             | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `rage-of-elements`             | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `tian-xia-character-guide`     | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `dark-archive-remastered`      | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `character-guide`              | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `impossible-lands`             | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `core-rulebook`                | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `advanced-players-guide`       | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `the-show-must-go-on`          | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `impossible-magic`             | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `guns-and-gears`               | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `battlecry`                    | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `cheliax-infernal-inheritance` | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `rival-academies`              | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `shining-kingdoms`             | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `draconic-codex`               | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `hellfire-dispatches`          | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `high-seas`                    | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `season-of-ghosts`             | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `hellbreakers`                 | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `gatewalkers`                  | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `myth-speakers`                | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `revenge-of-the-runelords`     | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `secrets-of-the-unlit-star`    | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `troubles-in-grayce`           | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `hells-destiny`                | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `bastion-of-blasphemies`       | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `the-dead-gods-hand`           | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `wardens-of-wildwood`          | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `curtain-call`                 | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `triumph-of-the-tusk`          | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `spore-war`                    | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `shades-of-blood`              | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `prey-for-death`               | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `claws-of-the-tyrant`          | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `clockwork-mystery`            | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `tian-xia-world-guide`         | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |
| `foolish-housekeeping`         | [foundryvtt/pf2e `pf2e-8.6.0`](https://github.com/foundryvtt/pf2e/releases/tag/pf2e-8.6.0) |

The vocabulary each import adds to `core-rules` (traits, senses, damage types,
Lore statistics), under `content/packs/core-rules/imported/<pack>/`, comes from
the same release; the rest of `core-rules` is written by hand.

Only remastered, ORC-licensed entries are imported, except from the books the book registry flags `legacy`
(`libs/rules/catalog/src/books.json`): pre-remaster books under the Open Game License that the remaster
books still point at (see below). Pioneer is not affiliated
with Foundry Gaming LLC or the pf2e system maintainers.

## Radix Colors (test fixture)

`tools/radix-scales.ts` holds the sRGB values of six scales from
[@radix-ui/colors](https://github.com/radix-ui/colors) 3.0.0 (MIT licence,
Copyright (c) 2021 Radix). Tests compare frontier's colour scales to them for
contrast. Nothing from it ships in the app.

## Artwork

The blood-splatter overlay on a wounded character avatar (`libs/frontier/src/styles/blood-splatter.webp`) is
["Slightly blue ink splatter – Cropped"](https://commons.wikimedia.org/wiki/File:Slightly_blue_ink_splatter_%E2%80%93_Cropped.png)
by Balthazar on Wikimedia Commons, released into the public domain. No credit is required; it is used as a mask, so
only its shape shows, in the danger colour. The file keeps only the shape (its alpha channel), as lossless WebP.

## Contributor checklist for content packs

1. Declare the licence in the pack manifest.
2. Include rules text only for ORC-licensed material, and always include a
   source reference. This holds for hand edits to imported packs too: text
   comes from the pinned Foundry data first, then the source book or the
   entry's Archives of Nethys page where Foundry has none (ADR-0087). Never
   invent text; an entry with no source stays empty.
3. No Paizo art, logos or trade dress.
4. Never put Paizo content behind anything that costs money or requires sign-up.
   The content browser, rules text and the Legal page (with content cache
   downloads) stay public without an account.
