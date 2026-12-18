/**
 * The Sheet's feats and class features (ADR 0018): every feat taken, by level, and every class feature gained, each a
 * name that opens its rules text. A feat picked anyway, past the rules, is flagged; one needing re-selection is marked.
 */
import { Badge, Card, Loader, Text, Tooltip } from '@mantine/core';
import { useEffect, useState } from 'react';

import type { CharacterFeaturesView } from '../../engine/desktop-engine';
import { engineClient } from '../../state/app-store';
import { EntryName } from '../EntryDetail';

export function FeaturesCard({ id, revision }: { readonly id: string; readonly revision: unknown }) {
  const [view, setView] = useState<CharacterFeaturesView>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    let live = true;
    void engineClient()
      .call('features', id)
      .then(
        (found) => live && setView(found),
        (caught: unknown) => live && setError(caught instanceof Error ? caught.message : String(caught)),
      );

    return () => {
      live = false;
    };
  }, [id, revision]);

  return (
    <Card withBorder p="sm" data-testid="features-card">
      <Text className="card-title" mb={6}>
        Feats &amp; features
      </Text>
      {error !== undefined ? (
        <Text size="sm" c="red">
          {error}
        </Text>
      ) : view === undefined ? (
        <Loader size="xs" />
      ) : (
        <div className="features-columns">
          <div>
            <Text size="xs" fw={700} c="dimmed" mb={2}>
              Feats
            </Text>
            {view.feats.length === 0 ? (
              <Text size="sm" c="dimmed">
                None yet.
              </Text>
            ) : (
              <div className="feature-rows">
                {view.feats.map((feat) => (
                  <div key={feat.slot} className="feature-row" data-feat={feat.name} data-override={feat.override === true ? 'true' : undefined}>
                    <span className="feature-level">{feat.level}</span>
                    <EntryName characterId={id} contentId={feat.id} name={feat.name} />
                    {feat.override === true && (
                      <Tooltip label="Picked anyway, past the rules (an override)">
                        <Badge size="xs" color="orange" variant="light" data-testid="sheet-override">
                          ⚑ anyway
                        </Badge>
                      </Tooltip>
                    )}
                    {feat.invalid === true && feat.override !== true && (
                      <Badge size="xs" color="red" variant="light">
                        re-select
                      </Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div>
            <Text size="xs" fw={700} c="dimmed" mb={2}>
              Class features
            </Text>
            {view.features.length === 0 ? (
              <Text size="sm" c="dimmed">
                None.
              </Text>
            ) : (
              <div className="feature-rows">
                {view.features.map((feature) => (
                  <div key={`${feature.level}:${feature.id}`} className="feature-row" data-class-feature={feature.name}>
                    <span className="feature-level">{feature.level}</span>
                    <EntryName characterId={id} contentId={feature.id} name={feature.name} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
