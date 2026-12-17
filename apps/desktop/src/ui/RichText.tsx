import { Text } from '@mantine/core';
import { Fragment } from 'react';

import type { BlockView, InlineView } from '../engine/rich-text-view';

function Inline({ nodes }: { readonly nodes: ReadonlyArray<InlineView> }) {
  return (
    <>
      {nodes.map((node, index) => {
        if (node.text === '\n') {
          return <br key={index} />;
        }

        const style = { fontWeight: node.bold === true ? 700 : undefined, fontStyle: node.italic === true ? 'italic' : undefined };

        return node.ref === true ? (
          <span key={index} className="rich-ref" style={style}>
            {node.text}
          </span>
        ) : (
          <span key={index} style={style}>
            {node.text}
          </span>
        );
      })}
    </>
  );
}

function Block({ block }: { readonly block: BlockView }) {
  switch (block.type) {
    case 'paragraph':
      return (
        <Text size="sm" mb={6}>
          <Inline nodes={block.content} />
        </Text>
      );
    case 'heading':
      return (
        <Text size="sm" fw={700} mt={6} mb={4}>
          <Inline nodes={block.content} />
        </Text>
      );
    case 'list': {
      const Tag = block.ordered ? 'ol' : 'ul';

      return (
        <Tag className="rich-list">
          {block.items.map((item, index) => (
            <li key={index}>
              {item.map((child, childIndex) => (
                <Block key={childIndex} block={child} />
              ))}
            </li>
          ))}
        </Tag>
      );
    }
    case 'table':
      return (
        <table className="rich-table">
          <tbody>
            {block.rows.map((row, index) => (
              <tr key={index}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex}>
                    <Inline nodes={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    case 'rule':
      return <hr />;
  }
}

/** A content description, rendered from the engine's rich text view (never HTML). */
export function RichText({ blocks }: { readonly blocks: ReadonlyArray<BlockView> }) {
  if (blocks.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        No description.
      </Text>
    );
  }

  return (
    <>
      {blocks.map((block, index) => (
        <Fragment key={index}>
          <Block block={block} />
        </Fragment>
      ))}
    </>
  );
}
