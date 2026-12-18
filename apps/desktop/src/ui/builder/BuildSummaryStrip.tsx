/**
 * Build mode's header strip (ADR 0018, after the design brief's R2): what the choices change, grouped and weighted.
 * The attributes are the largest group, with the key attribute and partial boosts marked and a brief highlight when a
 * value changes; then the defences (Hit Points, AC, saves, Perception); then class DC and Speed. Smaller than Play's
 * header. "Sheet" opens the whole live sheet in a drawer, as a peek.
 */
import { Button, Drawer, Text, Tooltip } from '@mantine/core';
import { useEffect, useRef, useState } from 'react';

import type { StatView } from '../../engine/sheet-view';
import { useApp } from '../../state/app-store';
import { Sheet } from '../SheetPage';
import { StatNumber } from '../StatNumber';
import { ATTRIBUTE_LONG, ATTRIBUTE_SHORT } from './glyphs';

/** The attribute totals last seen, by key: a change flashes the value for a second. */
function useChanged(values: ReadonlyArray<readonly [string, number | undefined]>): ReadonlySet<string> {
  const previous = useRef<Map<string, number | undefined> | undefined>(undefined);
  const [changed, setChanged] = useState<ReadonlySet<string>>(new Set());
  const signature = values.map(([key, value]) => `${key}=${String(value)}`).join(',');

  useEffect(() => {
    const before = previous.current;
    previous.current = new Map(values);

    if (before === undefined) {
      return undefined;
    }

    const now = new Set(values.filter(([key, value]) => before.has(key) && before.get(key) !== value).map(([key]) => key));

    if (now.size === 0) {
      return undefined;
    }

    setChanged(now);
    const timer = setTimeout(() => setChanged(new Set()), 900);

    return () => clearTimeout(timer);
    // The signature stands for `values`.
  }, [signature]);

  return changed;
}

function Defence({ stat, caption }: { readonly stat: StatView | undefined; readonly caption: string }) {
  return (
    <div className="strip-cell">
      <span className="strip-value">{stat === undefined ? '—' : <StatNumber stat={stat} />}</span>
      <span className="strip-caption">{caption}</span>
    </div>
  );
}

export function BuildSummaryStrip({ id }: { readonly id: string }) {
  const sheet = useApp((state) => state.sheets[id]);
  const boosts = useApp((state) => state.builds[id]?.view?.boosts);
  const [open, setOpen] = useState(false);
  const view = sheet?.result?.view;
  const attributes = view?.attributes ?? [];
  const changed = useChanged(attributes.map((attribute) => [attribute.key, attribute.total] as const));

  if (view === undefined) {
    return (
      <div className="build-strip" data-testid="build-strip">
        <Text size="sm" c={sheet?.status === 'failed' ? 'red' : 'dimmed'} p="xs">
          {sheet?.status === 'failed' ? `The sheet could not be worked out: ${sheet.error}` : 'Working out the sheet…'}
        </Text>
      </div>
    );
  }

  const save = (key: string): StatView | undefined => view.saves.find((each) => each.key.endsWith(key));
  const partial = new Set(boosts?.partial ?? []);

  return (
    <div className="build-strip" data-testid="build-strip">
      <section className="strip-group strip-attributes" aria-label="Attributes">
        <span className="strip-title">Attributes</span>
        <div className="strip-row">
          {attributes.map((attribute) => {
            const key = attribute.key.replace('attribute:', '');
            const isKey = boosts?.keyAttribute === key;
            const half = partial.has(key);

            return (
              <div key={attribute.key} className={`strip-attribute${changed.has(attribute.key) ? ' flash' : ''}${isKey ? ' key' : ''}`} data-attribute={key} data-changed={changed.has(attribute.key) ? 'true' : undefined}>
                <span className="strip-attribute-value">
                  <StatNumber stat={attribute} />
                </span>
                <span className="strip-caption">
                  {ATTRIBUTE_SHORT[key] ?? key}
                  {isKey && (
                    <Tooltip label={`Key attribute: ${ATTRIBUTE_LONG[key] ?? key}. Your class DC and most class numbers use it.`} multiline w={260}>
                      <span className="strip-mark" aria-label="key attribute">
                        ▲
                      </span>
                    </Tooltip>
                  )}
                  {half && (
                    <Tooltip label="Partial boost: at +4 or more a boost counts half, and the next boost to it raises it by 1." multiline w={260}>
                      <span className="strip-mark partial" aria-label="partial boost" data-partial="true">
                        ½
                      </span>
                    </Tooltip>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </section>
      <section className="strip-group" aria-label="Defences">
        <span className="strip-title">Defences</span>
        <div className="strip-row">
          <Defence stat={view.hp} caption="HP" />
          <Defence stat={view.ac} caption="AC" />
          <Defence stat={save('fortitude')} caption="Fort" />
          <Defence stat={save('reflex')} caption="Ref" />
          <Defence stat={save('will')} caption="Will" />
          <Defence stat={view.perception} caption="Perc" />
        </div>
      </section>
      <section className="strip-group" aria-label="Other">
        <span className="strip-title">Other</span>
        <div className="strip-row">
          <Defence stat={view.classDc} caption="Class DC" />
          <Defence stat={view.speed} caption="Speed" />
        </div>
      </section>
      <Button size="compact-xs" variant="subtle" onClick={() => setOpen(true)} className="strip-sheet" title="The whole live sheet, as a peek">
        Sheet
      </Button>
      <Drawer opened={open} onClose={() => setOpen(false)} position="right" size="80%" title="Live sheet">
        {sheet?.result !== undefined && <Sheet view={view} result={sheet.result} />}
      </Drawer>
    </div>
  );
}
