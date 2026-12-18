/**
 * One quiet line at the top of Build (ADR 0018, after the design brief's R7): a small accent dot, the count, the
 * required choices still open (feats, boosts, skills, languages, the spells a spontaneous caster must know; never gear,
 * prepared spells or details) and the picks needing re-selection, each a link to its cell, and "Next" opening the
 * picker on the first. No coloured bar: the owner asked for a gentle notice. The count is the engine's; when nothing is
 * left the line says so.
 */
import { Anchor, Button, Group, Text } from '@mantine/core';

import type { SlotView } from '../../engine/build-view';
import { needsReselection, openRequired, useOpenPicker } from './build-ui';

const SHOWN = 6;

export function OpenChoicesBanner({ slots, current, overrides, onFocus }: { readonly slots: ReadonlyArray<SlotView>; readonly current: number; readonly overrides: number; readonly onFocus: (key: string) => void }) {
  const open = useOpenPicker();
  const left = openRequired(slots, current);

  if (left.length === 0) {
    return (
      <Text size="xs" c="dimmed" className="open-choices done" data-testid="open-choices" data-count={0}>
        ✓ Every required choice up to level {current} is made.
        {overrides > 0 ? ` ⚑ ${overrides} pick${overrides === 1 ? '' : 's'} made anyway, past the rules.` : ''}
      </Text>
    );
  }

  const invalid = left.filter(needsReselection).length;

  return (
    <Group gap={8} wrap="nowrap" className="open-choices" data-testid="open-choices" data-count={left.length}>
      <span className={`open-choices-dot${invalid > 0 ? ' invalid' : ''}`} aria-hidden="true" />
      <Text size="xs" fw={600} className="open-choices-count">
        {left.length} choice{left.length === 1 ? '' : 's'} left
        {invalid > 0 ? ` (${invalid} to re-select)` : ''}:
      </Text>
      <Text size="xs" c="dimmed" className="open-choices-list" lineClamp={1}>
        {left.slice(0, SHOWN).map((slot, index) => (
          <span key={slot.key}>
            {index > 0 ? ' · ' : ''}
            <Anchor component="button" size="xs" {...(needsReselection(slot) ? { c: 'red' } : {})} onClick={() => onFocus(slot.key)} data-open-slot={slot.key}>
              L{slot.level} {slot.label}
            </Anchor>
          </span>
        ))}
        {left.length > SHOWN ? ` · and ${left.length - SHOWN} more` : ''}
      </Text>
      <Button
        size="compact-xs"
        variant="subtle"
        color="gray"
        style={{ flex: 'none' }}
        onClick={() => {
          const [first] = left;

          if (first !== undefined) {
            onFocus(first.key);
            open({ slotKey: first.key, queue: left.map((slot) => slot.key) });
          }
        }}
        data-testid="next-choice"
      >
        Next ▸
      </Button>
    </Group>
  );
}
