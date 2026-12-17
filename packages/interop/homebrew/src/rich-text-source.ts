import type { JsonValue } from '@pioneer/rules/core';

/**
 * A description as a homebrew author writes it, compiled to the rich text every entry carries (content-model.md, "Rich
 * text"). A small, safe subset of Markdown:
 *
 * - paragraphs are separated by a blank line; a single line break inside one is a space;
 * - `#`, `##` and `###` start headings; a line of `---` alone is a thematic break;
 * - lines starting `- ` or `* ` are a bulleted list, `1. ` a numbered one;
 * - `**strong**` and `*emphasis*` (or `_emphasis_`) mark text;
 * - `[[player-core/spell:fireball]]` or `[[player-core/spell:fireball|fireball]]` links to an entry, `[[spell:breathe-frost]]`
 *   to one of this pack; the compiler resolves the reference to its id and reports one that names nothing;
 * - `[one-action]`, `[two-actions]`, `[three-actions]`, `[reaction]` and `[free-action]` are action glyphs.
 *
 * Never HTML: anything else is text.
 */

/** A `[[pack/slug]]` link before it is resolved to an id: the reference as written, and the label. */
export interface PendingRef {
  readonly reference: string;
  readonly label: string | undefined;
}

/** Turns a reference into the id it names, or undefined when it names nothing (the compiler reports it). */
export type ResolveRef = (reference: string) => string | undefined;

const ACTION_GLYPHS: Readonly<Record<string, string>> = {
  'one-action': 'one',
  'two-actions': 'two',
  'three-actions': 'three',
  reaction: 'reaction',
  'free-action': 'free',
};

/** Links, action glyphs, and marked text, in the order a scan meets them. */
const INLINE = /\[\[(?<ref>[^\]|]+)(?:\|(?<label>[^\]]+))?\]\]|\[(?<glyph>one-action|two-actions|three-actions|reaction|free-action)\]|\*\*(?<strong>[^*]+)\*\*|\*(?<em>[^*]+)\*|\b_(?<under>[^_]+)_\b/gu;

const HEADING = /^(?<hashes>#{1,3})\s+(?<text>.+)$/u;
const BULLET = /^[-*]\s+(?<text>.*)$/u;
const NUMBERED = /^\d+[.)]\s+(?<text>.*)$/u;
const RULE = /^-{3,}$/u;

type Inline = JsonValue;

function text(value: string, marks?: ReadonlyArray<string>): ReadonlyArray<Inline> {
  if (value.length === 0) {
    return [];
  }

  return marks === undefined ? [{ type: 'text', text: value }] : [{ type: 'text', text: value, marks: [...marks] }];
}

/** The inline nodes of one run of text; an unresolved link becomes its label (or reference) and is reported. */
function inline(run: string, resolve: ResolveRef, unresolved: Array<string>): Array<Inline> {
  const nodes: Array<Inline> = [];
  let last = 0;

  for (const match of run.matchAll(INLINE)) {
    nodes.push(...text(run.slice(last, match.index)));
    last = match.index + match[0].length;
    const { ref, label, glyph, strong, em, under } = match.groups ?? {};

    if (ref !== undefined) {
      const id = resolve(ref.trim());

      if (id === undefined) {
        unresolved.push(ref.trim());
        nodes.push(...text(label ?? ref));
      } else {
        nodes.push(label === undefined ? { type: 'ref', id } : { type: 'ref', id, label: label.trim() });
      }
    } else if (glyph !== undefined) {
      nodes.push({ type: 'action-cost', cost: ACTION_GLYPHS[glyph] ?? 'one' });
    } else if (strong !== undefined) {
      nodes.push(...text(strong, ['strong']));
    } else {
      nodes.push(...text(em ?? under ?? '', ['emphasis']));
    }
  }

  nodes.push(...text(run.slice(last)));

  return nodes;
}

/** One block of lines (no blank line inside): a heading, a rule, a list, or a paragraph. */
function block(lines: ReadonlyArray<string>, resolve: ResolveRef, unresolved: Array<string>): Array<JsonValue> {
  const [first = ''] = lines;
  const heading = lines.length === 1 ? HEADING.exec(first) : null;

  if (heading?.groups !== undefined) {
    const { hashes = '#', text: title = '' } = heading.groups;

    return [{ type: 'heading', level: hashes.length, content: inline(title, resolve, unresolved) }];
  }

  if (lines.length === 1 && RULE.test(first)) {
    return [{ type: 'rule' }];
  }

  const bullets = lines.map((line) => BULLET.exec(line)?.groups?.['text']);
  const numbers = lines.map((line) => NUMBERED.exec(line)?.groups?.['text']);

  for (const [items, ordered] of [
    [bullets, false],
    [numbers, true],
  ] as const) {
    if (items.every((item) => item !== undefined)) {
      return [
        {
          type: 'list',
          ordered,
          items: items.map((item) => [{ type: 'paragraph', content: inline(item ?? '', resolve, unresolved) }]),
        },
      ];
    }
  }

  const content = inline(lines.join(' '), resolve, unresolved);

  return content.length === 0 ? [] : [{ type: 'paragraph', content }];
}

/**
 * The rich text `source` describes, and the references it names that resolve to nothing. An empty description is an
 * empty document.
 */
export function richTextOf(
  source: string,
  resolve: ResolveRef,
): { readonly richText: JsonValue; readonly unresolved: ReadonlyArray<string> } {
  const unresolved: Array<string> = [];

  const blocks = source
    .replaceAll('\r\n', '\n')
    .split(/\n\s*\n/u)
    .map((chunk) =>
      chunk
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0),
    )
    .filter((lines) => lines.length > 0)
    .flatMap((lines) => block(lines, resolve, unresolved));

  return { richText: blocks, unresolved };
}
