/** The messages between the UI and the engine worker. */
import type { DesktopEngine } from './desktop-engine';

/** The engine methods the UI may call. */
export type EngineMethod =
  | 'configure'
  | 'hydrate'
  | 'generate'
  | 'importFile'
  | 'sheet'
  | 'createDraft'
  | 'duplicate'
  | 'reload'
  | 'discard'
  | 'fileText'
  | 'edit'
  | 'playEdit'
  | 'damage'
  | 'undo'
  | 'redo'
  | 'setTrackers'
  | 'setTrackerHeld'
  | 'preparation'
  | 'dailyPreparations'
  | 'setProfile'
  | 'profileImpact'
  | 'summary'
  | 'moveImpact'
  | 'setProfiles'
  | 'extras'
  | 'setNotes'
  | 'setEntryNote'
  | 'setCustomEntries'
  | 'adjustmentTargets'
  | 'addAdjustment'
  | 'toggleAdjustment'
  | 'removeAdjustment'
  | 'build'
  | 'options'
  | 'detail'
  | 'features'
  | 'spellbook'
  | 'abilities'
  | 'shop';

export type EngineCalls = {
  readonly [M in EngineMethod]: DesktopEngine[M];
};

export interface EngineRequest {
  readonly id: number;
  readonly method: EngineMethod;
  readonly args: ReadonlyArray<unknown>;
}

export type EngineResponse =
  | { readonly id: number; readonly ok: true; readonly result: unknown; readonly ms: number }
  | { readonly id: number; readonly ok: false; readonly error: string; readonly ms: number };
