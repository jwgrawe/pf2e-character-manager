// The web view's side of signed updates (ADR 0009). The native commands in `src-tauri/src/updates.rs` own the update
// URLs and the signature check; this module only names a channel, reports progress and keeps the shared state the
// Settings section and the start-up banner both show.

import { getVersion } from '@tauri-apps/api/app';
import { Channel, invoke } from '@tauri-apps/api/core';
import { create } from 'zustand';

import { inTauri } from '../storage/tauri-storage';
import { loadUpdateSettings, saveUpdateSettings, startupCheckDue } from './update-settings';
import type { UpdateChannel, UpdateSettings } from './update-settings';

export interface UpdateInfo {
  readonly version: string;
  readonly currentVersion: string;
  readonly notes: string | null;
  readonly date: string | null;
}

type DownloadEvent =
  | { readonly event: 'started'; readonly data: { readonly contentLength: number | null } }
  | { readonly event: 'progress'; readonly data: { readonly chunkLength: number } }
  | { readonly event: 'finished' };

export type UpdateStatus =
  | { readonly kind: 'idle' }
  | { readonly kind: 'checking' }
  | { readonly kind: 'up-to-date' }
  | { readonly kind: 'available'; readonly update: UpdateInfo }
  | { readonly kind: 'downloading'; readonly update: UpdateInfo; readonly received: number; readonly total: number | null }
  | { readonly kind: 'installed'; readonly update: UpdateInfo }
  | { readonly kind: 'error'; readonly message: string };

interface UpdaterState {
  readonly supported: boolean;
  readonly currentVersion: string | undefined;
  readonly settings: UpdateSettings;
  readonly status: UpdateStatus;
  /** The start-up banner was dismissed for this session. */
  readonly bannerDismissed: boolean;
  setChannel(channel: UpdateChannel): void;
  setCheckOnStart(on: boolean): void;
  check(): Promise<void>;
  install(): Promise<void>;
  restart(): Promise<void>;
  dismissBanner(): void;
  /** Loads the version and, when due, runs the start-up check. */
  start(): Promise<void>;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export const useUpdater = create<UpdaterState>((set, get) => {
  const supported = inTauri();
  const settings = supported ? loadUpdateSettings() : { channel: 'nightly' as const, checkOnStart: false, lastCheck: undefined };

  function store(next: UpdateSettings): void {
    saveUpdateSettings(next);
    set({ settings: next });
  }

  return {
    supported,
    currentVersion: undefined,
    settings,
    status: { kind: 'idle' },
    bannerDismissed: false,

    setChannel(channel) {
      store({ ...get().settings, channel });
      // An update found on the other channel no longer applies.
      set({ status: { kind: 'idle' } });
    },

    setCheckOnStart(on) {
      store({ ...get().settings, checkOnStart: on });
    },

    async check() {
      if (!get().supported) {
        return;
      }
      const kind = get().status.kind;
      if (kind === 'checking' || kind === 'downloading') {
        return;
      }
      set({ status: { kind: 'checking' } });
      try {
        const update = await invoke<UpdateInfo | null>('check_for_update', { channel: get().settings.channel });
        store({ ...get().settings, lastCheck: new Date().toISOString() });
        set({ status: update === null ? { kind: 'up-to-date' } : { kind: 'available', update } });
      } catch (error) {
        set({ status: { kind: 'error', message: `Could not check for updates: ${errorText(error)}` } });
      }
    },

    async install() {
      const status = get().status;
      if (status.kind !== 'available') {
        return;
      }
      const { update } = status;
      set({ status: { kind: 'downloading', update, received: 0, total: null } });
      try {
        const onEvent = new Channel<DownloadEvent>();
        onEvent.onmessage = (message) => {
          const current = get().status;
          if (current.kind !== 'downloading') {
            return;
          }
          if (message.event === 'started') {
            set({ status: { ...current, total: message.data.contentLength } });
          } else if (message.event === 'progress') {
            set({ status: { ...current, received: current.received + message.data.chunkLength } });
          }
        };
        await invoke<void>('install_update', { onEvent });
        // On Windows the installer has closed the app by now; elsewhere the new version runs after a restart.
        set({ status: { kind: 'installed', update } });
      } catch (error) {
        set({ status: { kind: 'error', message: `The update was not installed: ${errorText(error)}` } });
      }
    },

    async restart() {
      await invoke<void>('restart_app');
    },

    dismissBanner() {
      set({ bannerDismissed: true });
    },

    async start() {
      if (!get().supported) {
        return;
      }
      try {
        set({ currentVersion: await getVersion() });
      } catch (error) {
        console.error('[pf2e-cm] could not read the app version', error);
      }
      if (startupCheckDue(get().settings, Date.now())) {
        await get().check();
      }
    },
  };
});
