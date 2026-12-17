import '@mantine/core/styles.css';
import './app.css';

import { createTheme, localStorageColorSchemeManager, MantineProvider } from '@mantine/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App';
import { startEngine } from './engine/engine-client';
import { initApp, useApp } from './state/app-store';
import { localStoragePersistence, MemoryStorage } from './storage/memory-storage';
import { inTauri, TauriStorage } from './storage/tauri-storage';

/** The colour scheme is an app setting (Settings → Appearance), kept in this app's own storage: dark unless changed. */
const COLOR_SCHEME_KEY = 'pf2e-cm.color-scheme';
const colorSchemeManager = localStorageColorSchemeManager({ key: COLOR_SCHEME_KEY });

const theme = createTheme({
  primaryColor: 'teal',
  fontFamily: 'system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
});

// Inside the Tauri shell the library is a real folder; in a plain browser (Vite dev, Playwright) it is in memory, kept
// in the browser's storage across reloads with `?persist` (the end-to-end tests restart the app that way).
const persist = new URLSearchParams(window.location.search).has('persist');

initApp(inTauri() ? new TauriStorage() : new MemoryStorage(undefined, persist ? localStoragePersistence() : undefined), startEngine());
void useApp.getState().start();

// Play edits are saved shortly after the last one; write what is pending before the window goes away.
if (inTauri()) {
  void import('@tauri-apps/api/window').then(({ getCurrentWindow }) =>
    getCurrentWindow().onCloseRequested(async (event) => {
      try {
        await useApp.getState().flushSaves();
      } catch (error) {
        // Keep the window open: the play bar shows the failed save, so nothing is lost silently.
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
