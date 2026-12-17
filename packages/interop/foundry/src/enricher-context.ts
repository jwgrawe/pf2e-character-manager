import { InlineKind, InlineLabel } from '@pioneer/rules/sdk';
import type { ContentId } from '@pioneer/rules/sdk';
import type { ValueOf } from '@pioneer/shared/kernel';

import type { Marks, RunNode } from './rich-text-run';

/** What translating an enricher needs: the entries links can point to, the marks around it, and a place to report. */

/** Imported entries and Foundry names, for `@UUID` links and `[[/act]]` macros (`foundryLinks`). */
export interface FoundryLinks {
  /** Imported entries by the compendium UUIDs that name them, by document id and by document name. */
  readonly entries: ReadonlyMap<string, ContentId>;
  /** Foundry's name for every item document in the release, by the same UUIDs. */
  readonly names: ReadonlyMap<string, string>;
  /** The book (Foundry's `publication.title`) of every item document in the release, by the same UUIDs. */
  readonly books: ReadonlyMap<string, string>;
  /** Imported actions by Foundry slug (`trip`), for `[[/act trip]]`. */
  readonly actions: ReadonlyMap<string, ContentId>;
  /** Every action's Foundry name by its slug, for an action outside the import. */
  readonly actionNames: ReadonlyMap<string, string>;
}

/** No entries and no names: every link stays text. */
export const NO_LINKS: FoundryLinks = {
  entries: new Map(),
  names: new Map(),
  books: new Map(),
  actions: new Map(),
  actionNames: new Map(),
};

export interface EnricherContext {
  readonly links: FoundryLinks;
  readonly marks: Marks;
  /** Records an enricher, or a part of one, that could not be translated (`@UUID[journals]`, `@Template[type:x]`). */
  readonly report: (problem: string) => void;
  /** Records an enricher, or a part of one, left out on purpose and why (`@Check[traits]`): not a gap to fix. */
  readonly drop: (problem: string, reason: DropReason) => void;
}

/** Why part of an enricher is left out on purpose. */
export const DropReason = {
  /** Pioneer's node has no field for it (a check's traits, a link's DC). */
  NoNode: 'no-node',
  /** It only tags or styles the Foundry page: a roll option with no namespace, a table class. */
  Presentation: 'presentation',
  /** It reads the actor, item or kingdom the description is written for; the description has none. */
  ReadsActor: 'reads-actor',
} as const;

export type DropReason = ValueOf<typeof DropReason>;

/** How a dropped enricher or markup is listed: what was left out, then why. */
export function droppedEntry(what: string, reason: DropReason): string {
  return `${what} ${reason}`;
}

/** `text` as a run piece with the surrounding marks; nothing for empty text. */
export function textRun(text: string | undefined, { marks }: EnricherContext): Array<RunNode> {
  return text === undefined || text === '' ? [] : [{ type: InlineKind.Text, text, marks }];
}

/** A Foundry `{label}` as an inline label; reported under `problem` and left out when it does not fit one. */
export function inlineLabel(
  label: string | undefined,
  problem: string,
  context: EnricherContext,
): InlineLabel | undefined {
  if (label === undefined) {
    return undefined;
  }

  const parsed = InlineLabel.safeParse(label.trim());

  if (!parsed.success) {
    context.report(problem);
  }

  return parsed.data;
}

/** An enricher's name and the parameters it translates or deliberately ignores. */
export interface EnricherParams {
  readonly enricher: string;
  readonly handled: ReadonlySet<string>;
  /** Parameters left out on purpose, with the reason each has no place in the node. */
  readonly dropped?: ReadonlyMap<string, DropReason>;
}

/** Drops each parameter in `dropped`, and reports each that is neither translated nor ignored, as `<enricher>[<param>]`. */
export function reportParams(
  params: ReadonlyMap<string, string>,
  { enricher, handled, dropped }: EnricherParams,
  context: EnricherContext,
): void {
  for (const key of params.keys()) {
    const reason = dropped?.get(key);

    if (reason !== undefined) {
      context.drop(`${enricher}[${key}]`, reason);
    } else if (!handled.has(key)) {
      context.report(`${enricher}[${key}]`);
    }
  }
}
