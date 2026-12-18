/**
 * Any content entry's rules text on demand: an item, a condition, a feat. `EntryName` shows a name that opens
 * `EntryDetailModal`, which reads the entry's facts, traits and text through the engine's `detail` (the same call the
 * builder's picker and the spell and ability details use), so every list that names content can show what it does.
 */
import { Alert, Badge, Group, Loader, Modal, Stack, Text, Title, UnstyledButton } from '@mantine/core';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';

import type { EntryDetailView } from '../engine/desktop-engine';
import { engineClient } from '../state/app-store';
import { RichText } from './RichText';

/** An entry's facts, traits, source and text, as a modal or a panel shows them. */
export function EntryDetailBody({ detail, children }: { readonly detail: EntryDetailView; readonly children?: ReactNode }) {
  return (
    <Stack gap={6}>
      {(detail.level !== undefined || detail.traits.length > 0 || (detail.rarity !== undefined && detail.rarity !== 'common')) && (
        <Group gap={4}>
          {detail.level !== undefined && <Badge variant="outline">Level {detail.level}</Badge>}
          {detail.rarity !== undefined && detail.rarity !== 'common' && (
            <Badge size="xs" color="orange">
              {detail.rarity}
            </Badge>
          )}
          {detail.traits.map((trait) => (
            <Badge key={trait} size="xs" variant="light" color="gray">
              {trait}
            </Badge>
          ))}
        </Group>
      )}
      {detail.source !== undefined && (
        <Text size="xs" c="dimmed">
          {detail.source}
          {detail.homebrew ? ' (homebrew)' : ''}
        </Text>
      )}
      {detail.facts.length > 0 && (
        <dl className="facts detail-facts">
          {detail.facts.map((fact) => (
            <Fact key={fact.label} label={fact.label} value={fact.value} />
          ))}
        </dl>
      )}
      {children}
      {detail.description.length === 0 ? (
        <Text size="sm" c="dimmed">
          The content has no rules text for this entry.
        </Text>
      ) : (
        <RichText blocks={detail.description} />
      )}
    </Stack>
  );
}

function Fact({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  );
}

/** A content entry's detail in a modal; `contentId` is the entry's id, `name` the title shown while it loads. */
export function EntryDetailModal({
  characterId,
  contentId,
  name,
  onClose,
  children,
}: {
  readonly characterId: string;
  readonly contentId: string;
  readonly name: string;
  readonly onClose: () => void;
  readonly children?: ReactNode;
}) {
  const [detail, setDetail] = useState<EntryDetailView | null>();

  useEffect(() => {
    let live = true;

    void engineClient()
      .call('detail', characterId, contentId)
      .then((found) => live && setDetail(found ?? null))
      .catch(() => live && setDetail(null));

    return () => {
      live = false;
    };
  }, [characterId, contentId]);

  return (
    <Modal opened onClose={onClose} size="lg" title={<Title order={4}>{detail?.name ?? name}</Title>} data-testid="entry-detail">
      {detail === undefined && <Loader size="sm" />}
      {detail === null && (
        <Stack gap={6}>
          {children}
          <Alert color="orange" p="xs">
            This entry&apos;s content is not loaded, so its rules text can&apos;t be shown.
          </Alert>
        </Stack>
      )}
      {detail !== undefined && detail !== null && <EntryDetailBody detail={detail}>{children}</EntryDetailBody>}
    </Modal>
  );
}

/**
 * A content entry's name that opens its detail when clicked. `children` (default: the name) is what the button shows;
 * `extra` goes into the modal above the rules text (how a condition currently changes the numbers, say).
 */
export function EntryName({
  characterId,
  contentId,
  name,
  children,
  extra,
  size = 'sm',
  fw,
}: {
  readonly characterId: string;
  readonly contentId: string;
  readonly name: string;
  readonly children?: ReactNode;
  readonly extra?: ReactNode;
  readonly size?: string;
  readonly fw?: number;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <UnstyledButton className="entry-name" onClick={() => setOpen(true)} title={`What ${name} does`} data-entry-name={name}>
        <Text span size={size} {...(fw === undefined ? {} : { fw })}>
          {children ?? name}
        </Text>
      </UnstyledButton>
      {open && (
        <EntryDetailModal characterId={characterId} contentId={contentId} name={name} onClose={() => setOpen(false)}>
          {extra}
        </EntryDetailModal>
      )}
    </>
  );
}
