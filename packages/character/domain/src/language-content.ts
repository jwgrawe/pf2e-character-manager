import { LanguageCount } from '@pioneer/rules/rule-elements';
import type { ChoiceValue, ContentRegistry } from '@pioneer/rules/rule-elements';
import { AncestryId, ContentId, ContentKind } from '@pioneer/rules/sdk';
import type { ContentText, LanguageScript, Rarity } from '@pioneer/rules/sdk';

/** A language a pick names: its entry, name, rarity and script. */
export interface LanguageOption {
  readonly id: ContentId;
  readonly name: ContentText;
  readonly rarity: Rarity;
  /** The writing system it is written in; undefined where the rules give none. */
  readonly script: LanguageScript | undefined;
}

/** What an ancestry gives the languages: those every member speaks, and how many more to pick, from which. */
export interface AncestryLanguages {
  /** The ancestry, which the languages it grants are known from. */
  readonly id: ContentId;
  readonly name: ContentText;
  readonly granted: ReadonlyArray<ContentId>;
  readonly count: LanguageCount;
  readonly options: ReadonlyArray<ContentId>;
}

/** What language slots are read from: every loaded language, the one a pick names, and each ancestry's languages. */
export interface LanguageContent {
  /** By name. */
  readonly languages: ReadonlyArray<LanguageOption>;
  readonly language: (pick: ChoiceValue) => LanguageOption | undefined;
  readonly ancestry: (id: ContentId) => AncestryLanguages | undefined;
}

const NONE = LanguageCount.parse(0);

/** The registry's languages and its ancestries' languages. */
export function languageContent(registry: ContentRegistry): LanguageContent {
  const entries = registry.packs.flatMap((pack) => pack.otherEntries);

  const byId = new Map(
    entries.flatMap((entry): Array<[ContentId, LanguageOption]> =>
      entry.kind === ContentKind.Language
        ? [[entry.id, { id: entry.id, name: entry.name, rarity: entry.rarity, script: entry.data.script }]]
        : [],
    ),
  );

  const languages = [...byId.values()].toSorted((left, right) => left.name.localeCompare(right.name));

  return {
    languages,
    language: (pick: ChoiceValue): LanguageOption | undefined => {
      const id = ContentId.safeParse(pick);

      return id.success ? byId.get(id.data) : undefined;
    },
    ancestry: (id: ContentId): AncestryLanguages | undefined => {
      const definition = registry.ancestry(AncestryId.parse(id))?.definition;

      if (definition === undefined) {
        return undefined;
      }

      const { languages: spoken = [], additionalLanguages } = definition;

      return {
        id,
        name: definition.name,
        granted: spoken,
        count: additionalLanguages?.count ?? NONE,
        options: additionalLanguages?.options ?? [],
      };
    },
  };
}
