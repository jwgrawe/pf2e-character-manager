/**
 * Help text for the app's own concepts, written for this app (game content shows its rules text instead). One pattern
 * everywhere: a section title with a dimmed one-line description under it, and an (i) beside the title for the longer
 * text on hover or focus.
 */
import { ActionIcon, Group, HoverCard, Text, Title } from '@mantine/core';
import type { TitleOrder } from '@mantine/core';
import type { ReactNode } from 'react';

export interface HelpEntry {
  /** One line, shown under a section title. */
  readonly line: string;
  /** More, behind the (i). */
  readonly more?: string;
}

export const HELP = {
  campaignProfiles: {
    line: 'A campaign profile is the books, homebrew and optional rules a group of characters is built with. Every character belongs to one.',
    more:
      'Make one profile per campaign or table. Its characters are offered only what the profile allows, and its optional rules apply to all of them. Changing the books, homebrew or rules of a profile that has characters first shows what would change for each of them; you then apply the change or cancel it.',
  },
  books: {
    line: 'The official books characters in this profile can use. Core rules are always on.',
    more: 'A pick from a book the profile no longer allows is kept and flagged, never deleted, so turning a book off can be undone.',
  },
  legacy: {
    line: 'Pre-Remaster books (OGL). Off by default; entries a Remaster book replaces are offered only while this is on.',
  },
  homebrew: {
    line: 'Your own content: packs in the library’s homebrew folder. Allow a pack here to offer it to every character in this profile.',
    more:
      'A pack is either a compiled .json file or a folder of YAML/JSON sources with a pack.yaml (see docs/homebrew-format.md). Put it in the homebrew folder of the library, then Reload homebrew. A pack with problems can’t be allowed until they are fixed; each problem is named by file › entry › path.',
  },
  optionalRules: {
    line: 'Variant rules from GM Core. All are off by default; each applies to every character in the profile.',
  },
  houseRules: {
    line: 'Free text for the table: house rules, rulings, hero point policy. It changes no number.',
  },
  locked: {
    line: 'A locked profile can’t be changed until it is unlocked, so a running campaign isn’t changed by accident.',
  },
  buildMode: {
    line: 'Build: every level, newest at the top. Click a choice to open the picker; plan levels ahead. Changes are saved as you make them.',
  },
  sheetMode: {
    line: 'Sheet: every number with its breakdown (hover or click one), inventory, spells and abilities.',
  },
  playMode: {
    line: 'Play: the character at the table. Hit Points, conditions, spells, points and uses; Undo takes back any change.',
  },
  notesMode: {
    line: 'Notes: your own text, custom entries and manual adjustments. Everything here is saved as you type.',
  },
  manualAdjustments: {
    line: 'A labelled bonus or penalty the rules engine doesn’t know about (a GM ruling, a homebrew blessing).',
    more:
      'An adjustment is a real modifier: it follows the stacking rules for its type (a +1 circumstance bonus doesn’t add to a +2 circumstance bonus), shows in breakdowns as "Manual: <label>", and can be switched off and on.',
  },
  customEntries: {
    line: 'Abilities, actions, items, features, companions or notes that aren’t in any book. Text only: they change no number.',
  },
  noteSections: {
    line: 'Free text about the character, in sections you can add, rename and remove.',
  },
  entryNotes: {
    line: 'Notes you wrote on a feat, item or other pick, with the ✎ beside it on the build page or in the inventory.',
  },
  history: {
    line: 'Earlier versions of the character file, kept in characters/.history/ (the last ten).',
    more:
      'Every change is saved as you make it. A version is kept when a build edit comes at least 5 minutes after the newest version, a play edit at least 15 minutes after it, and on every rename, restore and inventory change. Restoring a version keeps the text it replaces as the newest version, so a restore can itself be undone.',
  },
  undo: {
    line: 'Undo and Redo take back this session’s changes to the character, build and play alike (the last 100). They end when the app closes; the history keeps older versions.',
  },
  trackedResources: {
    line: 'Anything else you count with pips: a homebrew pool, charges, a GM’s countdown. Set a name, a maximum and when it refills.',
  },
  usesAndResources: {
    line: 'Per-day uses of innate spells, items and abilities, and resources you track yourself.',
  },
  startCharacter: {
    line: 'Open this character when the app starts, in the view used last. Only one character can have it.',
  },
  storage: {
    line: 'Characters are JSON files in the library’s characters folder, with earlier versions in characters/.history/. Campaign profiles are in library.json and homebrew in homebrew/.',
  },
  randomCharacter: {
    line: 'A complete, legal 1st-level character made by the rules engine, for trying things out.',
  },
} as const satisfies Readonly<Record<string, HelpEntry>>;

export type HelpKey = keyof typeof HELP;

/** An (i) that shows `text` on hover or focus; keyboard reachable. */
export function InfoTip({ text, label = 'More about this' }: { readonly text: string; readonly label?: string }) {
  return (
    <HoverCard width={320} position="bottom-start" withArrow shadow="md" openDelay={150} closeDelay={100}>
      <HoverCard.Target>
        <ActionIcon variant="subtle" color="gray" size="sm" radius="xl" aria-label={label} className="info-tip">
          i
        </ActionIcon>
      </HoverCard.Target>
      <HoverCard.Dropdown>
        <Text size="sm">{text}</Text>
      </HoverCard.Dropdown>
    </HoverCard>
  );
}

/** A dimmed help line, for under a section title. */
export function HelpLine({ help, children }: { readonly help?: HelpKey; readonly children?: ReactNode }) {
  return (
    <Text size="xs" c="dimmed" className="help-line">
      {help === undefined ? children : HELP[help].line}
    </Text>
  );
}

/** A section title with its help line under it and, when there is more to say, an (i) beside it. */
export function SectionTitle({
  title,
  help,
  order = 5,
  right,
  card = false,
}: {
  readonly title: ReactNode;
  readonly help: HelpKey;
  readonly order?: TitleOrder;
  /** Controls on the title's right. */
  readonly right?: ReactNode;
  /** As a dense card title (small caps) rather than a heading. */
  readonly card?: boolean;
}) {
  const entry: HelpEntry = HELP[help];

  return (
    <div className="section-title">
      <Group justify="space-between" wrap="nowrap" gap="xs">
        <Group gap={4} wrap="nowrap">
          {card ? <Text className="card-title">{title}</Text> : <Title order={order}>{title}</Title>}
          {entry.more !== undefined && <InfoTip text={entry.more} label={`About ${typeof title === 'string' ? title : 'this'}`} />}
        </Group>
        {right}
      </Group>
      <HelpLine help={help} />
    </div>
  );
}
