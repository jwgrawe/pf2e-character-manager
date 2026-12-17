import { Card, Stack, Tabs, Text, Title, Typography } from '@mantine/core';
import { marked } from 'marked';
import { useMemo } from 'react';
import type { MouseEvent } from 'react';

import contentLicenses from '../../../../CONTENT-LICENSES.md?raw';
import notice from '../../../../content/NOTICE.md?raw';
import license from '../../../../LICENSE?raw';
import thirdParty from '../../../../THIRD_PARTY_NOTICES.md?raw';
import { CommunityUseNotice } from './CommunityUseNotice';

/** Libraries bundled into the app itself (the engine's are in THIRD_PARTY_NOTICES.md). */
const APP_LIBRARIES: ReadonlyArray<readonly [string, string]> = [
  ['Tauri 2 and its fs, dialog and persisted-scope plugins', 'MIT or Apache-2.0'],
  ['React, React DOM', 'MIT'],
  ['Mantine', 'MIT'],
  ['Zustand', 'MIT'],
  ['marked', 'MIT'],
  ['zod, uuid, temporal-polyfill, htmlparser2, domhandler (engine)', 'MIT'],
];

/**
 * Renders one of the repository's own Markdown files. Links are not followed inside the app window (that would
 * navigate away from the app); their address is shown on hover instead.
 */
function Markdown({ source }: { readonly source: string }) {
  const html = useMemo(() => marked.parse(source, { async: false, gfm: true }), [source]);
  const stopLinks = (event: MouseEvent<HTMLDivElement>): void => {
    if (event.target instanceof HTMLElement && event.target.closest('a') !== null) {
      event.preventDefault();
    }
  };

  // The Markdown comes from files in this repository, bundled at build time, never from users or the network.
  return (
    <Typography>
      <div className="markdown" onClick={stopLinks} dangerouslySetInnerHTML={{ __html: html }} />
    </Typography>
  );
}

export function AboutPage() {
  return (
    <Stack>
      <Title order={2}>About &amp; licences</Title>
      <Card withBorder>
        <Stack gap="xs">
          <Text>
            <b>PF2e Character Manager</b> is a free, offline character builder and manager for Pathfinder Second
            Edition (Remastered). Its code is MIT-licensed. Game content is not covered by the MIT licence: Remaster rules
            are used under the ORC License, pre-Remaster rules under the OGL 1.0a, and Paizo setting material under
            Paizo&apos;s Community Use Policy.
          </Text>
          <Title order={5}>Paizo Community Use Policy</Title>
          <CommunityUseNotice />
        </Stack>
      </Card>
      <Tabs defaultValue="notice" keepMounted={false}>
        <Tabs.List>
          <Tabs.Tab value="notice">Content notice</Tabs.Tab>
          <Tabs.Tab value="content">Content licences</Tabs.Tab>
          <Tabs.Tab value="third-party">Third-party notices</Tabs.Tab>
          <Tabs.Tab value="license">Licence (MIT)</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="notice" pt="md">
          <Markdown source={notice} />
        </Tabs.Panel>
        <Tabs.Panel value="content" pt="md">
          <Markdown source={contentLicenses} />
        </Tabs.Panel>
        <Tabs.Panel value="third-party" pt="md">
          <Markdown source={thirdParty} />
          <Title order={4} mt="md">
            Libraries in the desktop app
          </Title>
          <ul>
            {APP_LIBRARIES.map(([name, terms]) => (
              <li key={name}>
                {name}: {terms}
              </li>
            ))}
          </ul>
        </Tabs.Panel>
        <Tabs.Panel value="license" pt="md">
          <pre style={{ whiteSpace: 'pre-wrap' }}>{license}</pre>
        </Tabs.Panel>
      </Tabs>
    </Stack>
  );
}
