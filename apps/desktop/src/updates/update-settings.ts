// Update preferences (ADR 0009). They belong to this installation, not to a library folder, so they live in the web
// view's own storage like the colour scheme.

export type UpdateChannel = 'stable' | 'nightly';

export interface UpdateSettings {
  readonly channel: UpdateChannel;
  /** Check once a day when the app starts. */
  readonly checkOnStart: boolean;
  /** ISO time of the last completed check, if any. */
  readonly lastCheck: string | undefined;
}

const KEY = 'pf2e-cm.updates';
const DAY_MS = 24 * 60 * 60 * 1000;

/** Nightly is the default while the project is pre-alpha: there are no stable releases yet. */
export const DEFAULT_UPDATE_SETTINGS: UpdateSettings = { channel: 'nightly', checkOnStart: true, lastCheck: undefined };

/** Reads stored settings; anything missing or malformed falls back to the default for that field. */
export function parseUpdateSettings(raw: string | null): UpdateSettings {
  if (raw === null) {
    return DEFAULT_UPDATE_SETTINGS;
  }
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return DEFAULT_UPDATE_SETTINGS;
  }
  if (typeof value !== 'object' || value === null) {
    return DEFAULT_UPDATE_SETTINGS;
  }
  const record = value as Record<string, unknown>;
  const lastCheck = typeof record['lastCheck'] === 'string' && !Number.isNaN(Date.parse(record['lastCheck'])) ? record['lastCheck'] : undefined;
  return {
    channel: record['channel'] === 'stable' || record['channel'] === 'nightly' ? record['channel'] : DEFAULT_UPDATE_SETTINGS.channel,
    checkOnStart: typeof record['checkOnStart'] === 'boolean' ? record['checkOnStart'] : DEFAULT_UPDATE_SETTINGS.checkOnStart,
    lastCheck,
  };
}

export function loadUpdateSettings(storage: Pick<Storage, 'getItem'> = window.localStorage): UpdateSettings {
  return parseUpdateSettings(storage.getItem(KEY));
}

export function saveUpdateSettings(settings: UpdateSettings, storage: Pick<Storage, 'setItem'> = window.localStorage): void {
  storage.setItem(KEY, JSON.stringify(settings));
}

/** Whether the start-up check is due: turned on, and no check in the last 24 hours. */
export function startupCheckDue(settings: UpdateSettings, now: number): boolean {
  if (!settings.checkOnStart) {
    return false;
  }
  if (settings.lastCheck === undefined) {
    return true;
  }
  return now - Date.parse(settings.lastCheck) >= DAY_MS;
}
