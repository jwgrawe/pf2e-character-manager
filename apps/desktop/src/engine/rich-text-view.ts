/**
 * Content descriptions (the engine's rich text) as a small view the UI renders without HTML: paragraphs, headings,
 * lists, tables and rules, with inline links, checks, damage, areas and durations turned into words. Pure.
 */
import type { BlockNode, InlineNode, RichText } from '@pioneer/rules/core';

import { humanise } from './sheet-view';

export interface InlineView {
  readonly text: string;
  readonly bold?: boolean;
  readonly italic?: boolean;
  /** A link to another entry, or a rules term (check, damage) the text names. */
  readonly ref?: boolean;
}

export type BlockView =
  | { readonly type: 'paragraph'; readonly content: ReadonlyArray<InlineView> }
  | { readonly type: 'heading'; readonly level: number; readonly content: ReadonlyArray<InlineView> }
  | { readonly type: 'list'; readonly ordered: boolean; readonly items: ReadonlyArray<ReadonlyArray<BlockView>> }
  | { readonly type: 'table'; readonly rows: ReadonlyArray<ReadonlyArray<ReadonlyArray<InlineView>>> }
  | { readonly type: 'rule' };

const ACTION_GLYPHS: Readonly<Record<string, string>> = {
  'one-action': '◆',
  'two-actions': '◆◆',
  'three-actions': '◆◆◆',
  reaction: '⟲',
  'free-action': '◇',
};

function inlineView(node: InlineNode, names: ReadonlyMap<string, string>): InlineView {
  switch (node.type) {
    case 'text': {
      const marks = (node.marks ?? []).map(String);

      return {
        text: String(node.text),
        ...(marks.includes('bold') || marks.includes('strong') ? { bold: true } : {}),
        ...(marks.includes('italic') || marks.includes('em') ? { italic: true } : {}),
      };
    }
    case 'line-break':
      return { text: '\n' };
    case 'ref':
      return { text: String(node.label ?? names.get(String(node.id)) ?? 'unknown entry'), ref: true };
    case 'check': {
      const dc = node.dc === undefined ? '' : 'against' in node.dc ? ` against ${humanise(String(node.dc.against))}` : `DC ${String(node.dc)} `;
      const statistic = humanise(String(node.statistic).split(':').at(-1) ?? '');

      return { text: String(node.label ?? `${dc}${node.basic === true ? 'basic ' : ''}${statistic}`.trim()), ref: true };
    }
    case 'damage':
      return {
        text: String(
          node.label ??
            node.instances
              .map((instance) => [instance.formula, instance.category, instance.damageType].filter((part) => part !== undefined).join(' '))
              .join(' plus ') + (node.healing === true ? ' healing' : ''),
        ),
        ref: true,
      };
    case 'template':
      return { text: `${Number(node.size)}-foot ${node.shape}${node.width === undefined ? '' : `, ${Number(node.width)} feet wide`}` };
    case 'duration':
      return { text: `${Number(node.count)} ${node.unit}${Number(node.count) === 1 ? '' : 's'}` };
    case 'action-cost':
      return { text: ACTION_GLYPHS[String(node.cost)] ?? String(node.cost) };
  }
}

function inlines(content: ReadonlyArray<InlineNode>, names: ReadonlyMap<string, string>): Array<InlineView> {
  return content.map((node) => inlineView(node, names));
}

function blockView(block: BlockNode, names: ReadonlyMap<string, string>): BlockView {
  switch (block.type) {
    case 'paragraph':
      return { type: 'paragraph', content: inlines(block.content, names) };
    case 'heading':
      return { type: 'heading', level: Number(block.level), content: inlines(block.content, names) };
    case 'list':
      return { type: 'list', ordered: block.ordered, items: block.items.map((item) => item.map((each) => blockView(each, names))) };
    case 'table':
      return { type: 'table', rows: [...(block.header === undefined ? [] : [block.header]), ...block.rows].map((row) => row.map((cell) => inlines(cell, names))) };
    case 'rule':
      return { type: 'rule' };
  }
}

/** `text` as blocks, link names from `names`; anything unreadable becomes an empty description, never an error. */
export function richTextView(text: unknown, names: ReadonlyMap<string, string>): Array<BlockView> {
  if (!Array.isArray(text)) {
    return typeof text === 'string' && text.length > 0 ? [{ type: 'paragraph', content: [{ text }] }] : [];
  }

  return (text as RichText).map((block) => blockView(block, names));
}
