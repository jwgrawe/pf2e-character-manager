/** The UI's handle on the engine worker: each call is a message, each answer a resolved promise. */
import type { EngineCalls, EngineMethod, EngineRequest, EngineResponse } from './engine-protocol';

interface Pending {
  readonly resolve: (value: never) => void;
  readonly reject: (error: Error) => void;
}

export class EngineClient {
  readonly #worker: Worker;
  readonly #pending = new Map<number, Pending>();
  #next = 1;

  public constructor(worker: Worker) {
    this.#worker = worker;
    worker.addEventListener('message', (event: MessageEvent<EngineResponse>) => {
      const response = event.data;
      const pending = this.#pending.get(response.id);

      if (pending === undefined) {
        return;
      }

      this.#pending.delete(response.id);

      if (response.ok) {
        // SAFETY: the worker answers each request with what the method it named returns (`EngineCalls`).
        (pending.resolve as (value: unknown) => void)(response.result);
      } else {
        pending.reject(new Error(response.error));
      }
    });
    worker.addEventListener('error', (event) => {
      for (const pending of this.#pending.values()) {
        pending.reject(new Error(`Engine worker failed: ${event.message}`));
      }

      this.#pending.clear();
    });
  }

  public call<M extends EngineMethod>(method: M, ...args: Parameters<EngineCalls[M]>): ReturnType<EngineCalls[M]> {
    const id = this.#next;
    this.#next += 1;
    const request: EngineRequest = { id, method, args };

    return new Promise((resolve, reject) => {
      this.#pending.set(id, { resolve, reject });
      this.#worker.postMessage(request);
    }) as ReturnType<EngineCalls[M]>;
  }
}

export function startEngine(): EngineClient {
  return new EngineClient(new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module', name: 'engine' }));
}
