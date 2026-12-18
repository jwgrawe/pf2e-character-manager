import { Alert, Badge, Button, Center, Group, List, Loader, Stack, Text } from '@mantine/core';
import { useCallback, useEffect, useState } from 'react';

import { useApp } from '../../state/app-store';
import { keepsBook, SpellbookModal } from '../sheet/Spellcasting';
import { PickerContext } from './build-ui';
import type { PickerRequest } from './build-ui';
import { BuildSummaryStrip } from './BuildSummaryStrip';
import { BuildTimeline } from './BuildTimeline';
import type { TimelineFocus } from './BuildTimeline';
import { OpenChoicesBanner } from './OpenChoicesBanner';
import { Picker } from './Picker';

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Build mode (ADR 0018): the remaining required choices in one line, the summary strip of what the choices change,
 * and the level timeline, newest level first, where every choice is a cell that opens the one shared picker. Levels
 * above the character's are a plan. Every edit is saved shortly after it is made (ADR 0017); Undo in the character
 * header takes it back.
 */
export function BuildPage({ id }: { readonly id: string }) {
  const build = useApp((state) => state.builds[id]);
  const loadBuild = useApp((state) => state.loadBuild);
  const edit = useApp((state) => state.edit);
  const [error, setError] = useState<string>();
  const [working, setWorking] = useState(false);
  const [bookOf, setBookOf] = useState<string>();
  const [picker, setPicker] = useState<PickerRequest>();
  const [focus, setFocus] = useState<TimelineFocus>();
  // Select the stable list, then filter: a selector returning a new array each time would re-render forever.
  const casting = useApp((state) => state.sheets[id]?.result?.play.casting);
  const books = casting?.filter(keepsBook);
  const openPicker = useCallback((request: PickerRequest) => setPicker(request), []);

  useEffect(() => {
    if (build === undefined) {
      void loadBuild(id);
    }
  }, [build, id, loadBuild]);

  const view = build?.view;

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

  const setCharacterLevel = async (next: number): Promise<void> => {
    setError(undefined);
    setWorking(true);

    try {
      await edit(id, { field: 'level', value: next } as never);
    } catch (caught) {
      setError(describe(caught));
    } finally {
      setWorking(false);
    }
  };

  return (
    <PickerContext.Provider value={openPicker}>
      <Stack gap="xs" data-testid="build-page" data-level={view.level}>
        <OpenChoicesBanner slots={view.slots} current={view.level} overrides={view.overrides} onFocus={(key) => setFocus({ key, nonce: Date.now() })} />
        <BuildSummaryStrip id={id} />
        {error !== undefined && (
          <Alert color="red" withCloseButton onClose={() => setError(undefined)} title="Not allowed">
            {error}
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
        {(view.profile.rules.length > 0 || view.homebrew.enabled.length > 0 || (books ?? []).length > 0) && (
          <Group gap={6} data-testid="build-profile">
            {view.profile.rules.length > 0 && (
              <Text size="xs" c="dimmed">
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
        )}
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
        <BuildTimeline characterId={id} view={view} onLevel={(next) => void setCharacterLevel(next)} working={working} {...(focus === undefined ? {} : { focus })} />
      </Stack>
      {picker !== undefined && <Picker key={picker.slotKey} characterId={id} slotKey={picker.slotKey} {...(picker.queue === undefined ? {} : { queue: picker.queue })} onClose={() => setPicker(undefined)} />}
    </PickerContext.Provider>
  );
}
