/**
 * Build mode's main view (ADR 0018, after the design brief's R3 and R5): the levels as one vertical timeline, newest at
 * the top. Above the character's level sits a ghost "Level N+1 – not reached" section that reaches it; further levels
 * can be planned ahead (the owner's decision), their picks marked as a plan and checked again when reached. The
 * current level is open; older levels fold to one line unless they have open choices. A slim rail of levels 1–20 on
 * the left jumps to a level and shows each one's state.
 */
import { ActionIcon, Button, Menu, Text, Tooltip, UnstyledButton } from '@mantine/core';
import { useEffect, useMemo, useRef, useState } from 'react';

import type { SlotView } from '../../engine/build-view';
import type { BuildView } from '../../engine/desktop-engine';
import { ChoiceCell } from './ChoiceCell';
import { LevelSection } from './LevelSection';

const RAIL_TEXT: Readonly<Record<string, string>> = {
  done: 'all chosen',
  open: 'choices open',
  invalid: 'needs re-selection',
  planned: 'not reached: a plan',
  empty: 'nothing to choose',
};

export interface TimelineFocus {
  readonly key: string;
  /** Changes on every request, so asking for the same slot twice scrolls again. */
  readonly nonce: number;
}

export function BuildTimeline({
  characterId,
  view,
  onLevel,
  working,
  focus,
}: {
  readonly characterId: string;
  readonly view: BuildView;
  /** Sets the character's level. */
  readonly onLevel: (level: number) => void;
  readonly working: boolean;
  readonly focus?: TimelineFocus;
}) {
  const current = view.level;
  const [toggled, setToggled] = useState<ReadonlyMap<number, boolean>>(new Map());
  const [planAhead, setPlanAhead] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const byLevel = useMemo(() => {
    const map = new Map<number, Array<SlotView>>();

    for (const slot of view.slots) {
      map.set(slot.level, [...(map.get(slot.level) ?? []), slot]);
    }

    return map;
  }, [view.slots]);

  const expanded = (level: number): boolean => {
    const chosen = toggled.get(level);

    if (chosen !== undefined) {
      return chosen;
    }

    const summary = view.timeline[level - 1];

    return level === current || (level < current && (summary?.requiredOpen ?? 0) > 0);
  };

  const toggle = (level: number): void => setToggled(new Map([...toggled, [level, !expanded(level)]]));

  const reveal = (level: number): void => {
    if (level > current + 1) {
      setPlanAhead(true);
    }

    setToggled((before) => new Map([...before, [level, true]]));
    requestAnimationFrame(() => root.current?.querySelector(`[data-testid="level-${level}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  };

  // A slot asked for (from the open-choices notice): open its level, then scroll to its cell and focus it.
  useEffect(() => {
    if (focus === undefined) {
      return;
    }

    const slot = view.slots.find((each) => each.key === focus.key);

    if (slot === undefined) {
      return;
    }

    if (slot.level > current + 1) {
      setPlanAhead(true);
    }

    setToggled((before) => new Map([...before, [slot.level, true]]));
    const timer = setTimeout(() => {
      const cell = root.current?.querySelector<HTMLElement>(`[data-slot="${CSS.escape(focus.key)}"]`);
      cell?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      cell?.focus({ preventScroll: true });
    }, 30);

    return () => clearTimeout(timer);
    // Only a new request moves the view.
  }, [focus?.nonce]);

  const levels = Array.from({ length: 20 }, (_unused, index) => 20 - index).filter((level) => level <= current || level === current + 1 || planAhead);

  return (
    <div className="build-main" ref={root}>
      <nav className="level-rail" aria-label="Levels" data-testid="level-rail">
        {Array.from({ length: 20 }, (_unused, index) => 20 - index).map((level) => {
          const summary = view.timeline[level - 1];
          const state = summary?.state ?? 'empty';
          const label = `Level ${level}: ${RAIL_TEXT[state] ?? state}${level === current ? ' (current)' : ''}${(summary?.planned ?? 0) > 0 ? `, ${summary?.planned} planned` : ''}`;

          return (
            <Tooltip key={level} label={label} position="right" openDelay={200}>
              <UnstyledButton className={`rail-level${level === current ? ' current' : ''}${level > current ? ' above' : ''}`} data-rail-level={level} data-state={state} onClick={() => reveal(level)} aria-label={label}>
                <span className="rail-number">{level}</span>
                <span className="rail-dot" aria-hidden="true" />
              </UnstyledButton>
            </Tooltip>
          );
        })}
      </nav>
      <div className="timeline" data-testid="level-timeline">
        {current < 19 && (
          <div className="plan-ahead">
            <Button size="compact-xs" variant="subtle" color="gray" onClick={() => setPlanAhead(!planAhead)} data-testid="plan-ahead" aria-expanded={planAhead}>
              {planAhead ? `Hide levels ${current + 2}–20` : `Plan further ahead: levels ${current + 2}–20`}
            </Button>
          </div>
        )}
        {levels.map((level) => {
          const summary = view.timeline[level - 1];

          if (summary === undefined) {
            return null;
          }

          const ghost = level === current + 1;
          const actions = ghost ? (
            <Button size="compact-sm" onClick={() => onLevel(level)} loading={working} data-testid="level-up">
              Reach level {level}
            </Button>
          ) : level === current && current > 1 ? (
            <Menu position="bottom-end" withinPortal>
              <Menu.Target>
                <ActionIcon variant="subtle" color="gray" aria-label={`Level ${level} actions`} data-testid="level-menu">
                  ⋯
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item onClick={() => onLevel(level - 1)} disabled={working} data-testid="level-down">
                  Lower to level {level - 1}
                </Menu.Item>
                <Menu.Label>Picks above the new level are kept as a plan.</Menu.Label>
              </Menu.Dropdown>
            </Menu>
          ) : undefined;

          return (
            <LevelSection
              key={level}
              characterId={characterId}
              summary={summary}
              slots={byLevel.get(level) ?? []}
              boosts={view.boosts}
              current={current}
              expanded={expanded(level)}
              onToggle={() => toggle(level)}
              ghost={ghost}
              {...(actions === undefined ? {} : { actions })}
            />
          );
        })}
        {view.hidden.length > 0 && (
          <section className="level-section expanded" data-testid="kept-picks">
            <div className="level-head">
              <span className="level-title">Kept picks</span>
              <Text size="xs" c="dimmed">
                {view.hidden.length} pick{view.hidden.length === 1 ? '' : 's'} for slots the character no longer has: they come back if the slot does.
              </Text>
            </div>
            <div className="level-body">
              <div className="cell-grid">
                {view.hidden.map((slot) => (
                  <ChoiceCell key={slot.key} slot={slot} slots={view.hidden} />
                ))}
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
