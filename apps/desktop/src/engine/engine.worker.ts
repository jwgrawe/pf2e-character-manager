/**
 * The engine Web Worker: content loading and every derivation run here, off the UI thread. It answers the
 * `EngineRequest`s `engine-client.ts` posts with the plain data `DesktopEngine` returns.
 */
import { DesktopEngine } from './desktop-engine';
import type { EngineMethod, EngineRequest, EngineResponse } from './engine-protocol';

/** The parts of the worker global scope used here (the DOM lib, not the WebWorker lib, is in the app's tsconfig). */
declare const self: {
  readonly location: Location;
  postMessage(message: EngineResponse): void;
  addEventListener(type: 'message', listener: (event: MessageEvent<EngineRequest>) => void): void;
};

/** Bundles ship with the app under `/content/`; resolved against the worker's own URL so any origin works. */
async function fetchBundle(file: string): Promise<unknown> {
  const url = new URL(`${import.meta.env.BASE_URL}content/${file}`, self.location.href);
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Could not load content bundle ${file}: HTTP ${response.status}`);
  }

  return response.json();
}

const engine = new DesktopEngine(fetchBundle);

async function call(request: EngineRequest): Promise<unknown> {
  const method: EngineMethod = request.method;
  // SAFETY: the protocol pairs each method with its own argument tuple (`EngineCalls`), checked at the client.
  const target = engine[method] as (...args: Array<unknown>) => Promise<unknown>;

  return target.apply(engine, [...request.args]);
}

self.addEventListener('message', (event: MessageEvent<EngineRequest>) => {
  const request = event.data;
  const started = performance.now();

  call(request).then(
    (result) => {
      const response: EngineResponse = { id: request.id, ok: true, result, ms: performance.now() - started };
      self.postMessage(response);
    },
    (error: unknown) => {
      const response: EngineResponse = {
        id: request.id,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
        ms: performance.now() - started,
      };
      self.postMessage(response);
    },
  );
});
