import { Alert, Badge, Button, Center, Group, List, Loader, Stack, Text } from '@mantine/core';
import { useEffect, useMemo, useState } from 'react';

import type { SlotView } from '../../engine/build-view';
import { useApp } from '../../state/app-store';
import { LevelTimeline } from './LevelTimeline';
import { LiveStrip } from './LiveStrip';
import { SlotPicker } from './SlotPicker';
import { keepsBook, SpellbookModal } from '../sheet/Spellcasting';

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Level-up and build editing: every level's choices (feats, skill increases, boosts at 5/10/15/20, class feature
 * choices), with earlier picks editable. A change that breaks later picks marks them "needs re-selection". Every edit
 * is saved shortly after it is made (ADR 0017); Undo in the character header takes it back.
 */
export function BuildPage({ id }: { readonly id: string }) {
  const build = useApp((state) => state.builds[id]);
  const loadBuild = useApp((state) => state.loadBuild);
  const edit = useApp((state) => state.edit);
  const [level, setLevel] = useState<number>();
  const [error, setError] = useState<string>();
  const [working, setWorking] = useState(false);
  const [bookOf, setBookOf] = useState<string>();
  // Select the stable list, then filter: a selector returning a new array each time would re-render forever.
  const casting = useApp((state) => state.sheets[id]?.result?.play.casting);
  const books = casting?.filter(keepsBook);

  useEffect(() => {
    if (build === undefined) {
      void loadBuild(id);
    }
  }, [build, id, loadBuild]);

  const view = build?.view;
  const shownLevel = level ?? view?.level ?? 1;
  const byLevel = useMemo(() => {
    const map = new Map<number, Array<SlotView>>();

    for (const slot of view?.slots ?? []) {
      map.set(slot.level, [...(map.get(slot.level) ?? []), slot]);
    }

    return map;
  }, [view]);

  if (view === undefined) {
    return (
      <Center mih={200}>
        {build?.status === 'failed' ? (
          <Alert color="red" title="The build could not be read">
            {build.error}
          </Alert>
        ) : (
          <Loader />
        )}
      </Center>
    );
  }

  /** Runs one action; its refusal is shown. True when it worked. */
  const run = async (task: () => Promise<unknown>): Promise<boolean> => {
    setError(undefined);
    setWorking(true);

    try {
      await task();

      return true;
    } catch (caught) {
      setError(describe(caught));

      return false;
    } finally {
      setWorking(false);
    }
  };

  const setCharacterLevel = (next: number): Promise<boolean> =>
    run(async () => {
      await edit(id, { field: 'level', value: next } as never);
      setLevel(next);
    });

  const levelSlots = byLevel.get(shownLevel) ?? [];
  const invalidAll = view.slots.filter((slot) => slot.status === 'invalid');

  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Text size="sm" c="dimmed" data-testid="build-level">
          Level {view.level}: choose at any level on the timeline. Levels above {view.level} are a plan.
        </Text>
        <Group gap="xs">
          {view.level < 20 && (
            <Button size="xs" onClick={() => void setCharacterLevel(view.level + 1)} loading={working} data-testid="level-up">
              Level up to {view.level + 1}
            </Button>
          )}
          {view.level > 1 && (
            <Button size="xs" variant="default" onClick={() => void setCharacterLevel(view.level - 1)} disabled={working}>
              Level down
            </Button>
          )}
        </Group>
      </Group>
      <LiveStrip id={id} />
      {error !== undefined && (
        <Alert color="red" withCloseButton onClose={() => setError(undefined)} title="Not allowed">
          {error}
        </Alert>
      )}
      {invalidAll.length > 0 && (
        <Alert color="red" p="xs" title={`${invalidAll.length} pick${invalidAll.length === 1 ? '' : 's'} need re-selection`}>
          <List size="sm">
            {invalidAll.map((slot) => (
              <List.Item key={slot.key}>
                <Text span size="sm" style={{ cursor: 'pointer', textDecoration: 'underline dotted' }} onClick={() => setLevel(slot.level)}>
                  Level {slot.level}, {slot.label}
                </Text>
                : {slot.selectionName ?? slot.selection} — {slot.reason}
              </List.Item>
            ))}
          </List>
        </Alert>
      )}
      {view.issues.length > 0 && (
        <Alert color="orange" p="xs" title="Content problems">
          <List size="sm">
            {view.issues.map((issue) => (
              <List.Item key={issue}>{issue}</List.Item>
            ))}
          </List>
        </Alert>
      )}
      <Group gap={6} data-testid="build-profile">
        {view.profile.rules.length > 0 && (
          <Text size="sm" c="dimmed">
            Optional rules:
          </Text>
        )}
        {view.profile.rules.map((rule) => (
          <Badge key={rule} size="xs" variant="light" color="grape">
            {rule}
          </Badge>
        ))}
        {view.homebrew.enabled.length > 0 && (
          <Badge size="xs" variant="light" color="orange">
            Homebrew: {view.homebrew.enabled.join(', ')}
          </Badge>
        )}
        {(books ?? []).map((entry) => (
          <Button
            key={entry.entry}
            size="compact-xs"
            variant="light"
            title="Spells written in the book: a prepared slot offers only these"
            onClick={() => setBookOf(entry.entry)}
          >
            {entry.label} spellbook{entry.spellbook === undefined ? '' : ` (${entry.spellbook.spells})`}…
          </Button>
        ))}
      </Group>
      {bookOf !== undefined && (
        <SpellbookModal
          characterId={id}
          entry={(books ?? []).find((entry) => entry.entry === bookOf) ?? { entry: bookOf, label: bookOf, tradition: '', preparation: 'prepared', source: 'class', ranks: [] }}
          onClose={() => {
            setBookOf(undefined);
            void loadBuild(id);
          }}
        />
      )}
      <Group align="flex-start" wrap="nowrap" gap="sm">
        <LevelTimeline timeline={view.timeline} shown={shownLevel} onSelect={setLevel} hidden={view.hidden.length} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <Text size="sm" c="dimmed" mb={4}>
            {shownLevel > view.level
              ? `Level ${shownLevel} is not reached yet: picks here are a plan and don't count until then.`
              : `Level ${shownLevel} choices. Changing an earlier pick flags later picks it breaks as needing re-selection.`}
          </Text>
          <SlotPicker
            key={shownLevel}
            characterId={id}
            slots={levelSlots}
            revision={view}
            save={false}
            emptyText={`Nothing to choose at level ${shownLevel}.`}
            listHeight={400}
            notes={view.entryNotes}
          />
        </div>
      </Group>
    </Stack>
  );
}
