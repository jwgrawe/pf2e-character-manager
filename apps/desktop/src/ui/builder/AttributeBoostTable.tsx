/**
 * Every attribute boost in one table (ADR 0018, after the design brief's R4): a row per attribute, a column per set of
 * boosts (ancestry, background, class key, the free boosts of 1st, 5th, 10th, 15th and 20th level), the ancestry's
 * flaws and the voluntary ones, and the resulting modifier. A cell says itself whether it can be clicked and why not;
 * the engine works that out from the boost sets, so the table never guesses a rule. Levels 5, 10, 15 and 20 show only
 * their own column.
 */
import { Alert, Checkbox, Group, Text, Tooltip, UnstyledButton } from '@mantine/core';
import { useState } from 'react';

import type { BoostColumnView, BoostTableView } from '../../engine/build-view';
import { useApp } from '../../state/app-store';
import { ATTRIBUTE_LONG, ATTRIBUTE_SHORT } from './glyphs';

/** The slot that, filled, swaps the ancestry's boosts and flaws for two free boosts (Player Core). */
const ALTERNATE_BOOSTS_SLOT = 'alternate-boosts:1:ancestry';

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function AttributeBoostTable({
  id,
  table,
  levels,
  full = false,
  ancestryChosen = true,
}: {
  readonly id: string;
  readonly table: BoostTableView;
  /** Only the columns of these levels; every column when absent. */
  readonly levels?: ReadonlyArray<number>;
  /** With the flaws, the voluntary flaws and the alternate ancestry boosts (1st level). */
  readonly full?: boolean;
  readonly ancestryChosen?: boolean;
}) {
  const edit = useApp((state) => state.edit);
  const attributes = useApp((state) => state.sheets[id]?.result?.view.attributes);
  const [error, setError] = useState<string>();
  const [working, setWorking] = useState(false);
  const columns = levels === undefined ? table.columns : table.columns.filter((column) => levels.includes(column.level));

  const run = async (patches: ReadonlyArray<Record<string, unknown>>): Promise<void> => {
    setError(undefined);
    setWorking(true);

    try {
      for (const patch of patches) {
        await edit(id, patch as never);
      }
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setWorking(false);
    }
  };

  const toggle = (column: BoostColumnView, attribute: string): void => {
    const cell = column.cells[attribute];

    if (cell?.slot === undefined || working) {
      return;
    }

    void run([cell.checked ? { field: 'clearSlot', slot: cell.slot } : { field: 'selectSlot', slot: cell.slot, selection: attribute }]);
  };

  const toggleFlaw = (attribute: string, on: boolean): void => {
    if (on) {
      const used = new Set(table.voluntaryFlaws.map((flaw) => flaw.key));
      let index = 0;

      while (used.has(`flaw:1:ancestry:${index}`)) {
        index += 1;
      }

      void run([{ field: 'selectSlot', slot: `flaw:1:ancestry:${index}`, selection: attribute }]);
    } else {
      const taken = table.voluntaryFlaws.find((flaw) => flaw.attribute === attribute);

      if (taken !== undefined) {
        void run([{ field: 'clearSlot', slot: taken.key }]);
      }
    }
  };

  // Switching clears the ancestry boosts already placed: the slots they were in change.
  const toggleAlternate = (next: boolean): void => {
    const ancestry = table.columns.find((column) => column.level === 1 && column.source === 'ancestry');
    const placed = Object.values(ancestry?.cells ?? {}).flatMap((cell) => (cell.checked && cell.slot !== undefined ? [cell.slot] : []));

    void run([...placed.map((slot) => ({ field: 'clearSlot', slot })), next ? { field: 'selectSlot', slot: ALTERNATE_BOOSTS_SLOT, selection: 'alternate' } : { field: 'clearSlot', slot: ALTERNATE_BOOSTS_SLOT }]);
  };

  const modifier = (attribute: string): string => {
    const total = attributes?.find((each) => each.key === `attribute:${attribute}`)?.total;

    return total === undefined ? '—' : `${total >= 0 ? '+' : ''}${total}`;
  };

  return (
    <div className="boost-table-wrap" data-testid="boost-table" data-working={working ? 'true' : 'false'}>
      <table className="boost-table" style={{ opacity: working ? 0.85 : 1, cursor: working ? 'progress' : undefined }}>
        <thead>
          <tr>
            <th className="boost-attribute">Attribute</th>
            {full && <th title="The ancestry's flaws">Flaw</th>}
            {columns.map((column) => (
              <th key={column.key} data-column={column.key} className={column.planned ? 'planned' : undefined} title={column.planned ? 'Not reached yet: a plan' : undefined}>
                <span className="boost-column-label">{column.label}</span>
                <span className={`boost-count${column.invalid > 0 ? ' invalid' : column.placed < column.total && !column.planned ? ' open' : ''}`}>
                  {column.total === 0 ? '' : `${column.placed}/${column.total}`}
                </span>
              </th>
            ))}
            {full && <th title="Optional. A flaw lowers the attribute by 1; it gives nothing in return.">Voluntary flaw</th>}
            <th className="boost-total">Modifier</th>
          </tr>
        </thead>
        <tbody>
          {table.attributes.map((attribute) => {
            const isKey = table.keyAttribute === attribute;
            const partial = table.partial.includes(attribute);
            const voluntary = table.voluntaryFlaws.some((flaw) => flaw.attribute === attribute);
            const ancestryFlaw = table.ancestryFlaws.includes(attribute);

            return (
              <tr key={attribute} data-attribute={attribute}>
                <th scope="row" className="boost-attribute">
                  <span className="boost-short">{ATTRIBUTE_SHORT[attribute]}</span> {ATTRIBUTE_LONG[attribute]}
                  {isKey && (
                    <span className="strip-mark" title="Key attribute">
                      ▲
                    </span>
                  )}
                </th>
                {full && <td className="boost-flaw">{ancestryFlaw ? <span title="The ancestry's flaw: −1">−1</span> : ''}</td>}
                {columns.map((column) => {
                  const cell = column.cells[attribute];
                  // While a boost is being placed the table waits: a second click would read the slots before it.
                  const clickable = cell?.slot !== undefined && !working;
                  const label = `${column.label}: ${ATTRIBUTE_LONG[attribute] ?? attribute}${cell?.checked === true ? ', boosted' : ''}`;
                  const box = (
                    <UnstyledButton
                      className={`boost-cell${cell?.checked === true ? ' checked' : ''}${cell?.locked === true ? ' locked' : ''}${cell?.slot === undefined ? ' disabled' : ''}`}
                      aria-pressed={cell?.checked === true}
                      aria-label={label}
                      aria-disabled={!clickable}
                      data-boost-cell={`${column.key}:${attribute}`}
                      onClick={() => toggle(column, attribute)}
                    >
                      {cell?.checked === true ? (cell.locked ? '■' : '✓') : ''}
                    </UnstyledButton>
                  );

                  return (
                    <td key={column.key} className={column.planned ? 'planned' : undefined}>
                      {cell?.reason === undefined || cell.checked ? (
                        box
                      ) : (
                        <Tooltip label={cell.reason} openDelay={300}>
                          {box}
                        </Tooltip>
                      )}
                    </td>
                  );
                })}
                {full && (
                  <td>
                    <Checkbox
                      size="xs"
                      color="red"
                      aria-label={`Voluntary flaw: ${ATTRIBUTE_LONG[attribute] ?? attribute}`}
                      checked={voluntary}
                      disabled={!ancestryChosen || working || (ancestryFlaw && !voluntary)}
                      onChange={(event) => toggleFlaw(attribute, event.currentTarget.checked)}
                    />
                  </td>
                )}
                <td className="boost-total" data-partial={partial ? 'true' : undefined}>
                  {modifier(attribute)}
                  {partial && (
                    <span className="strip-mark partial" title="Partial boost: the next boost raises it by 1">
                      ½
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {full && (
        <Group gap="md" mt={6}>
          <Checkbox
            size="xs"
            label="Alternate ancestry boosts: two free boosts instead of the ancestry's boosts and flaw"
            checked={table.alternate}
            disabled={!ancestryChosen || working}
            onChange={(event) => toggleAlternate(event.currentTarget.checked)}
            data-testid="alternate-boosts"
          />
          <Text size="xs" c="dimmed">
            ✓ a boost you placed · ■ a fixed boost · one set can&apos;t boost the same attribute twice · at +4 and above a boost is partial (½).
          </Text>
        </Group>
      )}
      {error !== undefined && (
        <Alert color="red" p="xs" mt={6} withCloseButton onClose={() => setError(undefined)}>
          {error}
        </Alert>
      )}
    </div>
  );
}
