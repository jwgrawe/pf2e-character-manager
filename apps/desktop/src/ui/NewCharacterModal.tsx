import { Alert, Button, Group, Modal, Select, Stack, Text, TextInput } from '@mantine/core';
import { useState } from 'react';

import { useApp } from '../state/app-store';

const ROLES = [
  { value: '', label: 'Any class' },
  { value: 'melee', label: 'Melee' },
  { value: 'ranged', label: 'Ranged' },
  { value: 'tank', label: 'Tank' },
  { value: 'spellcaster', label: 'Spellcaster' },
  { value: 'healer', label: 'Healer' },
];

/**
 * A random character: the engine's character generator fills every level-1 choice from the profile's books. The
 * step-by-step creation wizard (route `create`) is the main way to make one.
 */
export function NewCharacterModal({ opened, onClose, profile }: { readonly opened: boolean; readonly onClose: () => void; readonly profile?: string | undefined }) {
  const createCharacter = useApp((state) => state.createCharacter);
  const settings = useApp((state) => state.settings);
  const [chosen, setChosen] = useState<string | null>(null);
  const target = chosen ?? profile ?? settings.defaultProfile;
  const busy = useApp((state) => state.busy);
  const [name, setName] = useState('');
  const [role, setRole] = useState<string>('');
  const [seed, setSeed] = useState('');
  const [error, setError] = useState<string>();

  const submit = async (): Promise<void> => {
    setError(undefined);

    try {
      const parsedSeed = seed.trim() === '' ? undefined : Number.parseInt(seed, 10);
      await createCharacter({
        ...(name.trim() === '' ? {} : { name: name.trim() }),
        ...(role === '' ? {} : { role }),
        ...(parsedSeed === undefined || Number.isNaN(parsedSeed) ? {} : { seed: parsedSeed }),
      }, target);
      setName('');
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  return (
    <Modal opened={opened} onClose={onClose} title="Random character" centered>
      <Stack>
        <Text size="sm" c="dimmed">
          Creates a complete level-1 character from the profile&apos;s books and rules, with every choice filled in at
          random. <b>New character</b> is the step-by-step way.
        </Text>
        <TextInput label="Name" placeholder="Leave empty for a random name" value={name} onChange={(event) => setName(event.currentTarget.value)} />
        <Select
          label="Campaign profile"
          data={settings.profiles.map((each) => ({ value: each.id, label: each.name }))}
          value={target}
          onChange={setChosen}
          allowDeselect={false}
          data-testid="random-profile"
        />
        <Select label="Role" data={ROLES} value={role} onChange={(value) => setRole(value ?? '')} allowDeselect={false} />
        <TextInput label="Seed (optional)" description="The same seed gives the same character" value={seed} onChange={(event) => setSeed(event.currentTarget.value)} />
        {error !== undefined && <Alert color="red">{error}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} loading={busy !== undefined}>
            Create
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
