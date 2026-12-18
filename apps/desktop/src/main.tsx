import '@mantine/core/styles.css';
import './app.css';

import { createTheme, localStorageColorSchemeManager, MantineProvider } from '@mantine/core';
import type { MantineColorsTuple } from '@mantine/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App';
import { startEngine } from './engine/engine-client';
import { initApp, useApp } from './state/app-store';
import { localStoragePersistence, MemoryStorage } from './storage/memory-storage';
import { inTauri, TauriStorage } from './storage/tauri-storage';
import { useUpdater } from './updates/updater';

/** The colour scheme is an app setting (Settings → Appearance), kept in this app's own storage: dark unless changed. */
const COLOR_SCHEME_KEY = 'pf2e-cm.color-scheme';
const colorSchemeManager = localStorageColorSchemeManager({ key: COLOR_SCHEME_KEY });

/**
 * Mantine's dark greys with more contrast (owner feedback): brighter text (shade 0) and dimmed text (shade 2) on a
 * darker body (shade 7). Cards and inputs (shade 6) and borders (shade 4) keep their distance from the body. Dimmed
 * text on the body is about 9:1, body text about 15:1 (Mantine's defaults: about 4.5:1 and 10:1).
 */
const highContrastDark: MantineColorsTuple = [
  '#ececec',
  '#d2d2d2',
  '#b2b2b2',
  '#8a8a8a',
  '#4d4d4d',
  '#383838',
  '#282828',
  '#1a1a1a',
  '#131313',
  '#0c0c0c',
];

const theme = createTheme({
  primaryColor: 'teal',
  colors: { dark: highContrastDark },
  fontFamily: 'system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
});

// Inside the Tauri shell the library is a real folder; in a plain browser (Vite dev, Playwright) it is in memory, kept
// in the browser's storage across reloads with `?persist` (the end-to-end tests restart the app that way).
const persist = new URLSearchParams(window.location.search).has('persist');

initApp(inTauri() ? new TauriStorage() : new MemoryStorage(undefined, persist ? localStoragePersistence() : undefined), startEngine());
void useApp.getState().start();
// Signed in-app updates (ADR 0009): reads the installed version and runs the once-a-day check if it is due.
void useUpdater.getState().start();

// Build and play edits are saved shortly after the last one (ADR 0017); write what is pending before the window goes away.
if (inTauri()) {
  void import('@tauri-apps/api/window').then(({ getCurrentWindow }) =>
    getCurrentWindow().onCloseRequested(async (event) => {
      try {
        await useApp.getState().flushSaves();
      } catch (error) {
        // Keep the window open: the character header shows the failed save, so nothing is lost silently.
        event.preventDefault();
        console.error('[pf2e-cm] could not save before closing', error);
      }
    }),
  );
} else {
  window.addEventListener('pagehide', () => void useApp.getState().flushSaves());
}

const root = document.getElementById('root');

if (root === null) {
  throw new Error('No #root element');
}

createRoot(root).render(
  <StrictMode>
    <MantineProvider theme={theme} defaultColorScheme="dark" colorSchemeManager={colorSchemeManager}>
      <App />
    </MantineProvider>
  </StrictMode>,
);
