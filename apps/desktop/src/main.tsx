import '@mantine/core/styles.css';
import './app.css';

import { createTheme, MantineProvider } from '@mantine/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App';
import { startEngine } from './engine/engine-client';
import { initApp, useApp } from './state/app-store';
import { MemoryStorage } from './storage/memory-storage';
import { inTauri, TauriStorage } from './storage/tauri-storage';

const theme = createTheme({
  primaryColor: 'teal',
  fontFamily: 'system-ui, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
});

// Inside the Tauri shell the library is a real folder; in a plain browser (Vite dev, Playwright) it is in memory.
initApp(inTauri() ? new TauriStorage() : new MemoryStorage(), startEngine());
void useApp.getState().start();

const root = document.getElementById('root');

if (root === null) {
  throw new Error('No #root element');
}

createRoot(root).render(
  <StrictMode>
    <MantineProvider theme={theme} defaultColorScheme="light">
      <App />
    </MantineProvider>
  </StrictMode>,
);
