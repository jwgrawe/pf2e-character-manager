# Content licences

The MIT licence in [LICENSE](LICENSE) covers this project's **source code only**. Game content is licensed separately, and the rules below apply to every content pack this project ships or generates. This is a working summary, not legal advice. Full analysis is in [docs/research/01-landscape/licensing_and_remaster.md](docs/research/01-landscape/licensing_and_remaster.md).

## Sources and their terms

| Content | Licence | Obligations |
|---|---|---|
| Pathfinder Remaster rules (Player Core, GM Core, Player Core 2, and later Remaster books) | ORC License (Library of Congress TX 9-307-067) | The ORC Notice, attribution of every upstream licensed work, a Reserved Material notice, and an Expressly Designated Licensed Material statement. Redistributed licensed material stays under ORC (share-alike). |
| Pre-Remaster ("legacy") rules | Open Game License 1.0a | The full OGL text and a Section 15 copyright list. Product Identity is excluded. |
| Paizo proper nouns and setting material (deities, places, characters, Lost Omens content) | Paizo Community Use Policy | The app must stay free, must carry Paizo's exact Community Use notice, must not imitate Paizo trade dress, and may use no Paizo artwork except the Community Use Package. |
| Data converted from the Foundry VTT pf2e system | Apache-2.0 for the code; game content as above | Keep Apache attribution for anything derived from Foundry's code. Strip image paths. Foundry's partnership rights with Paizo do **not** transfer to this project. |
| User homebrew | Owned by its author | None imposed by this project. |

## Current state

The repository includes content packs converted from Foundry VTT pf2e data, inherited from the vendored Pioneer engine (see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)). [content/NOTICE.md](content/NOTICE.md) covers that content: the Paizo Community Use Policy notice, ORC and OGL usage, and Foundry pf2e attribution. The remaining gaps are listed below.

Each pack also records its source book and licence. The repository is private. Before any public release, the app must show these notices on an About/Licences screen.

## Notices (checklist before any public release)

- [ ] ORC Notice: exact wording, plus Reserved Material and Expressly Designated statements. content/NOTICE.md describes ORC but does not yet quote the required notice text.
- [x] Upstream attributions (Paizo books; Foundry VTT pf2e system)
- [ ] OGL 1.0a full text and Section 15 list. content/NOTICE.md links to the text and lists the books; the full text must be included before publishing.
- [x] Paizo Community Use Policy notice (in content/NOTICE.md)
- [x] Notices shown in the app's About/Licences screen (full Community Use notice on the About and first-run screens; a summary in every footer)
