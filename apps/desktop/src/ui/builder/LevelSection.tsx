/**
 * One level of the Build timeline (ADR 0018, after the design brief's R3): a full-width section with a fixed category
 * column (origins, class features, attribute boosts, feats by type, skills, spells and slots, other choices) and a grid
 * of choice cells beside it, each choice's own choices indented under it. Class features are entries whose rules text
 * opens; the spell slots a level adds are summarised, their cells one click away. Collapsed, a level is one line.
 */
import { Badge, Button, Text, UnstyledButton } from '@mantine/core';
import { useState } from 'react';
import type { ReactNode } from 'react';

import type { BoostTableView, FeatureEntry, LevelSummary, SlotChange, SlotView } from '../../engine/build-view';
import { EntryDetailModal } from '../EntryDetail';
import { AttributeBoostTable } from './AttributeBoostTable';
import { CATEGORY_LABELS, childrenByParent, isOpenRequired, plural, topLevel } from './build-ui';
import { NestedCell } from './ChoiceCell';
import { OriginsBlock } from './OriginsBlock';

function Row({ label, children, category }: { readonly label: string; readonly children: ReactNode; readonly category: string }) {
  return (
    <div className="level-row" data-category={category}>
      <div className="level-row-label">{label}</div>
      <div className="level-row-body">{children}</div>
    </div>
  );
}

function changeText(change: SlotChange): string {
  return change.rank === 'cantrip' ? `${change.count} cantrip${change.count === 1 ? '' : 's'}` : `${change.count} rank ${change.rank}`;
}

/** "Wizard: 2 rank 1, 5 cantrips": the spell choices a level adds, by entry. */
function slotChangeSummary(changes: ReadonlyArray<SlotChange>): string {
  const entries = new Map<string, Array<SlotChange>>();

  for (const change of changes) {
    entries.set(change.entry, [...(entries.get(change.entry) ?? []), change]);
  }

  return [...entries].map(([entry, each]) => `${entry}: ${each.map(changeText).join(', ')}`).join(' · ');
}

function Feature({ characterId, feature, slots, all, tree }: { readonly characterId: string; readonly feature: FeatureEntry; readonly slots: ReadonlyArray<SlotView>; readonly all: ReadonlyArray<SlotView>; readonly tree: ReadonlyMap<string, ReadonlyArray<SlotView>> }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="feature" data-feature={feature.id}>
      <UnstyledButton className="feature-name entry-name" onClick={() => setOpen(true)} aria-label={`${feature.name}: rules text`}>
        {feature.name}
      </UnstyledButton>
      {slots.length > 0 && (
        <div className="cell-children">
          {slots.map((slot) => (
            <NestedCell key={slot.key} slot={slot} slots={all} tree={tree} />
          ))}
        </div>
      )}
      {open && <EntryDetailModal characterId={characterId} contentId={feature.id} name={feature.name} onClose={() => setOpen(false)} />}
    </div>
  );
}

export interface LevelSectionProps {
  readonly characterId: string;
  readonly summary: LevelSummary;
  /** The slots that open at this level. */
  readonly slots: ReadonlyArray<SlotView>;
  readonly boosts: BoostTableView;
  /** The character's level. */
  readonly current: number;
  readonly expanded: boolean;
  readonly onToggle: () => void;
  /** Buttons for the header's right side (lower the level, reach it). */
  readonly actions?: ReactNode;
  /** A ghost level above the character's, not reached yet. */
  readonly ghost?: boolean;
  /** Leave the origins and the boost table out (creation shows them on their own). */
  readonly without?: ReadonlyArray<'origins' | 'boosts'>;
}

export function LevelSection({ characterId, summary, slots, boosts, current, expanded, onToggle, actions, ghost = false, without = [] }: LevelSectionProps) {
  const [spellsOpen, setSpellsOpen] = useState(false);
  const { level } = summary;
  const planned = level > current;
  const tree = childrenByParent(slots);
  const top = topLevel(slots);
  const byCategory = (category: SlotView['category']): Array<SlotView> => top.filter((slot) => slot.category === category);
  const open = slots.filter((slot) => isOpenRequired(slot, current)).length;
  const invalid = slots.filter((slot) => slot.status === 'invalid' && slot.override === undefined).length;
  const overrides = slots.filter((slot) => slot.override !== undefined).length;
  const plannedPicks = slots.filter((slot) => slot.status === 'planned' && slot.selection !== undefined).length;
  const plannable = slots.filter((slot) => slot.status === 'planned').length;
  const picks = slots.flatMap((slot) => (slot.selectionName === undefined || slot.category === 'spells' || slot.category === 'boosts' || slot.category === 'skills' ? [] : [slot.selectionName]));
  const features = summary.featureEntries;
  const featureSlots = byCategory('features');
  const looseFeatureSlots = featureSlots.filter((slot) => slot.entry === undefined || !features.some((feature) => feature.id === slot.entry));
  const featRows = [...new Set(byCategory('feats').map((slot) => slot.label))];
  const spellSlots = byCategory('spells');
  const spellsShown = spellsOpen || spellSlots.length <= 4 || spellSlots.some((slot) => isOpenRequired(slot, current));
  const hasBoosts = slots.some((slot) => slot.category === 'boosts' && slot.kind === 'boost');

  return (
    <section
      className={`level-section${expanded ? ' expanded' : ''}${planned ? ' planned' : ''}${summary.current ? ' current' : ''}${ghost ? ' ghost' : ''}`}
      data-level={level}
      data-state={summary.state}
      data-testid={`level-${level}`}
      aria-label={`Level ${level}`}
    >
      <div className="level-head">
        <UnstyledButton className="level-toggle" onClick={onToggle} aria-expanded={expanded} data-testid={`level-toggle-${level}`}>
          <span className="level-caret" aria-hidden="true">
            {expanded ? '▾' : '▸'}
          </span>
          <span className="level-title">
            Level {level}
            {ghost ? ' – not reached' : ''}
          </span>
        </UnstyledButton>
        {summary.current && (
          <Badge size="xs" variant="filled" color="grape">
            current
          </Badge>
        )}
        {planned && !ghost && (
          <Badge size="xs" variant="outline" color="gray">
            not reached: a plan
          </Badge>
        )}
        {open > 0 && (
          <Badge size="xs" variant="light" color={invalid > 0 ? 'red' : 'orange'} data-testid="level-open">
            {invalid > 0 ? `${invalid} to re-select` : `${open} to choose`}
          </Badge>
        )}
        {overrides > 0 && (
          <Badge size="xs" variant="light" color="orange" title="Picked anyway, past the rules">
            ⚑ {overrides} anyway
          </Badge>
        )}
        {planned && plannable > 0 && (
          <Text size="xs" c="dimmed">
            {plannedPicks}/{plannable} planned
          </Text>
        )}
        {!expanded && (
          <Text size="xs" c="dimmed" className="level-line" title={[...summary.features, ...picks].join(', ')}>
            {[...summary.features, ...picks].join(' · ') || (slots.length === 0 ? 'Nothing to choose' : '')}
          </Text>
        )}
        <span style={{ flex: 1 }} />
        {actions}
      </div>
      {expanded && (
        <div className="level-body">
          {level === 1 && !without.includes('origins') && slots.some((slot) => slot.category === 'origins') && (
            <Row label={CATEGORY_LABELS.origins} category="origins">
              <OriginsBlock characterId={characterId} slots={slots} />
            </Row>
          )}
          {(features.length > 0 || featureSlots.length > 0) && (
            <Row label={CATEGORY_LABELS.features} category="features">
              <div className="feature-list">
                {features.map((feature) => (
                  <Feature key={feature.id} characterId={characterId} feature={feature} slots={featureSlots.filter((slot) => slot.entry === feature.id)} all={slots} tree={tree} />
                ))}
              </div>
              {looseFeatureSlots.length > 0 && (
                <div className="cell-grid">
                  {looseFeatureSlots.map((slot) => (
                    <NestedCell key={slot.key} slot={slot} slots={slots} tree={tree} />
                  ))}
                </div>
              )}
            </Row>
          )}
          {hasBoosts && !without.includes('boosts') && (
            <Row label={CATEGORY_LABELS.boosts} category="boosts">
              <AttributeBoostTable id={characterId} table={boosts} {...(level === 1 ? { full: true, ancestryChosen: slots.some((slot) => slot.key === 'ancestry' && slot.selection !== undefined) } : { levels: [level] })} />
            </Row>
          )}
          {featRows.map((label) => (
            <Row key={label} label={plural(label)} category="feats">
              <div className="cell-grid">
                {byCategory('feats')
                  .filter((slot) => slot.label === label)
                  .map((slot) => (
                    <NestedCell key={slot.key} slot={slot} slots={slots} tree={tree} showLabel={false} />
                  ))}
              </div>
            </Row>
          ))}
          {byCategory('skills').length > 0 && (
            <Row label={CATEGORY_LABELS.skills} category="skills">
              <div className="cell-grid">
                {byCategory('skills').map((slot) => (
                  <NestedCell key={slot.key} slot={slot} slots={slots} tree={tree} />
                ))}
              </div>
            </Row>
          )}
          {(spellSlots.length > 0 || summary.slotChanges.length > 0) && (
            <Row label={CATEGORY_LABELS.spells} category="spells">
              <Text size="xs" c="dimmed" mb={4} data-testid="slot-changes">
                {summary.slotChanges.length > 0 ? `New spell choices: ${slotChangeSummary(summary.slotChanges)}` : ''}
              </Text>
              {spellsShown ? (
                <div className="cell-grid">
                  {spellSlots.map((slot) => (
                    <NestedCell key={slot.key} slot={slot} slots={slots} tree={tree} />
                  ))}
                </div>
              ) : (
                <Button size="compact-xs" variant="subtle" onClick={() => setSpellsOpen(true)} data-testid="show-spells">
                  Show the {spellSlots.length} spell choices
                </Button>
              )}
            </Row>
          )}
          {byCategory('other').length > 0 && (
            <Row label={CATEGORY_LABELS.other} category="other">
              <div className="cell-grid">
                {byCategory('other').map((slot) => (
                  <NestedCell key={slot.key} slot={slot} slots={slots} tree={tree} />
                ))}
              </div>
            </Row>
          )}
          {level !== 1 && byCategory('origins').length > 0 && (
            <Row label={CATEGORY_LABELS.origins} category="origins">
              <div className="cell-grid">
                {byCategory('origins').map((slot) => (
                  <NestedCell key={slot.key} slot={slot} slots={slots} tree={tree} />
                ))}
              </div>
            </Row>
          )}
          {slots.length === 0 && features.length === 0 && (
            <Text size="sm" c="dimmed" px="sm" py={4}>
              Nothing to choose at level {level}.
            </Text>
          )}
        </div>
      )}
    </section>
  );
}
