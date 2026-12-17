import { Divider, Popover, Stack, Text } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';

import { signed } from '../engine/sheet-view';
import type { StatView } from '../engine/sheet-view';

export function formatTotal(stat: StatView): string {
  if (stat.total === undefined) {
    return '—';
  }

  return stat.display === 'modifier' ? signed(stat.total) : String(stat.total);
}

function valueText(value: number | undefined): string {
  return value === undefined ? '?' : signed(value);
}

/** Every source of a number: base terms, modifier lines (struck through when they do not count), overrides. */
export function Breakdown({ stat }: { readonly stat: StatView }) {
  return (
    <Stack gap={6} maw={420}>
      <Text fw={700}>
        {stat.label}: {formatTotal(stat)}
        {stat.rank !== undefined && (
          <Text span c="dimmed" fw={400} size="sm">
            {' '}
            ({stat.rank})
          </Text>
        )}
      </Text>
      {stat.error !== undefined && (
        <Text size="sm" c="red">
          {stat.error}
        </Text>
      )}
      <table className="breakdown">
        <tbody>
          {stat.base.map((term, index) => (
            <tr key={`base-${index}`}>
              <td>{term.label}</td>
              <td className="value">{signed(term.value)}</td>
            </tr>
          ))}
          {stat.lines.map((line, index) => (
            <tr key={`line-${index}`} className={line.status === 'applied' ? undefined : 'not-counted'} title={line.note}>
              <td>
                {line.label}{' '}
                <Text span size="xs" c="dimmed">
                  {line.type}
                  {line.note === undefined ? '' : ` — ${line.note}`}
                </Text>
              </td>
              <td className="value">{valueText(line.value)}</td>
            </tr>
          ))}
          {stat.overrides.map((line, index) => (
            <tr key={`override-${index}`}>
              <td>
                {line.label}{' '}
                <Text span size="xs" c="dimmed">
                  {line.status}
                </Text>
              </td>
              <td className="value">{line.text}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {stat.conditional.length > 0 && (
        <>
          <Divider label="Situational — not included in the total" labelPosition="left" />
          <table className="breakdown">
            <tbody>
              {stat.conditional.map((line, index) => (
                <tr key={`conditional-${index}`}>
                  <td>
                    {line.label}{' '}
                    <Text span size="xs" c="dimmed">
                      {line.type}, when {line.when}
                      {line.beaten === true ? ' (a larger bonus of this type already applies)' : ''}
                    </Text>
                  </td>
                  <td className="value">{valueText(line.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Stack>
  );
}

/** A derived number; hovering, focusing or clicking it shows its breakdown. A mark flags situational lines. */
export function StatNumber({ stat, size }: { readonly stat: StatView; readonly size?: string }) {
  const [opened, { open, close, toggle }] = useDisclosure(false);
  const situational = stat.conditional.length > 0;

  return (
    <Popover opened={opened} onChange={(next) => (next ? open() : close())} position="bottom" withArrow shadow="md" width="auto">
      <Popover.Target>
        <button
          type="button"
          className="stat-number"
          style={size === undefined ? undefined : { fontSize: size }}
          aria-label={`${stat.label} ${formatTotal(stat)}: show breakdown`}
          data-stat={stat.key}
          onMouseEnter={open}
          onMouseLeave={close}
          onFocus={open}
          onBlur={close}
          onClick={toggle}
        >
          {formatTotal(stat)}
          {situational && (
            <span className="situational" title="Has situational modifiers">
              ◆
            </span>
          )}
        </button>
      </Popover.Target>
      <Popover.Dropdown style={{ pointerEvents: 'none' }}>
        <Breakdown stat={stat} />
      </Popover.Dropdown>
    </Popover>
  );
}
