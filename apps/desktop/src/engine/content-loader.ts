/**
 * Lazy, per-book content loading for the engine worker (engine backlog P1).
 *
 * Official packs arrive as build-time bundles (`scripts/bundle-content.ts`) that were validated when they were
 * written, so they are registered through the engine's trusted path. Homebrew packs come from the library's
 * `homebrew/` folder at runtime and are always fully validated; a pack that fails is reported, never dropped silently.
 */
import {
  ContentRegistry,
  contentPackFromContents,
  contentPackFromKindEntries,
  ContentEntry,
  packContentsFromFiles,
} from '@pioneer/rules/rule-elements';
import type { ContentPack } from '@pioneer/rules/rule-elements';
import type { JsonValue } from '@pioneer/rules/sdk';
import * as z from 'zod';

import { BUNDLE_FORMAT, CORE_RULES_PACK } from './content-index';
import type { BundleIndex, PackBundle } from './content-index';

/** Fetches a bundle file (`index.json` or `<pack>.json`) as parsed JSON. */
export type BundleFetcher = (file: string) => Promise<unknown>;

/** A homebrew pack file as the library holds it: `{ "pack": <manifest>, "entries": [...] }`. */
export const HomebrewPackFile = z.strictObject({
  pack: z.record(z.string(), z.json()),
  entries: z.array(z.json()).min(1),
});

/** A problem found while loading content, shown to the user. */
export interface ContentIssue {
  readonly source: string;
  readonly message: string;
}

/** A homebrew file as read from the library. */
export interface HomebrewFile {
  readonly fileName: string;
  readonly text: string;
}

/** Timing of one registry build, for the time-to-first-sheet measurement. */
export interface LoadTiming {
  readonly packs: ReadonlyArray<string>;
  /** Packs fetched and decoded by this call (the rest came from the cache). */
  readonly fetched: ReadonlyArray<string>;
  readonly fetchMs: number;
  readonly registerMs: number;
}

function messageOf(error: unknown): string {
  if (error instanceof z.ZodError) {
    return error.issues
      .slice(0, 3)
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
  }

  return error instanceof Error ? error.message : String(error);
}

/** Builds content registries over a chosen set of packs, fetching each pack once. */
export class BundledContent {
  readonly #fetch: BundleFetcher;
  readonly #packs = new Map<string, Promise<ContentPack>>();
  #index: Promise<BundleIndex> | undefined;
  #homebrew: ReadonlyArray<ContentPack> = [];

  public constructor(fetcher: BundleFetcher) {
    this.#fetch = fetcher;
  }

  public async index(): Promise<BundleIndex> {
    this.#index ??= this.#fetch('index.json').then((raw) => {
      const index = raw as BundleIndex;

      if (index.format !== BUNDLE_FORMAT) {
        throw new Error(`Content bundles are format ${index.format}; this build reads ${BUNDLE_FORMAT}. Rebuild them.`);
      }

      return index;
    });

    return this.#index;
  }

  /** One official pack, fetched and decoded once. */
  public async pack(id: string): Promise<ContentPack> {
    let pending = this.#packs.get(id);

    if (pending === undefined) {
      pending = this.#fetch(`${id}.json`).then((raw) => {
        const bundle = raw as PackBundle;

        if (bundle.format !== BUNDLE_FORMAT) {
          throw new Error(`Bundle ${id} is format ${bundle.format}; expected ${BUNDLE_FORMAT}`);
        }

        // SAFETY: the build script validated these entries with the engine's own schemas and source check, and the
        // bundle ships inside the app. Re-validating them is what made a cold load take seconds.
        return contentPackFromKindEntries(bundle.file as JsonValue, [bundle.entries as ReadonlyArray<ContentEntry>]);
      });
      this.#packs.set(id, pending);
      pending.catch(() => this.#packs.delete(id));
    }

    return pending;
  }

  /** Whether `id` names an official pack in the bundle index. */
  public async has(id: string): Promise<boolean> {
    return (await this.index()).packs.some((pack) => pack.id === id);
  }

  /**
   * Replaces the homebrew packs with those in `files`. Each is fully validated; a file that fails is reported and
   * left out, the others still load.
   */
  public setHomebrew(files: ReadonlyArray<HomebrewFile>): ReadonlyArray<ContentIssue> {
    const issues: Array<ContentIssue> = [];
    const packs: Array<ContentPack> = [];

    for (const { fileName, text } of files) {
      try {
        const file = HomebrewPackFile.parse(JSON.parse(text));
        const contents = packContentsFromFiles(file.pack as JsonValue, [file.entries as JsonValue]);

        if (contents.file.license !== 'homebrew') {
          throw new Error(`a pack in homebrew/ must have licence "homebrew", not "${contents.file.license}"`);
        }

        packs.push(contentPackFromContents(contents));
      } catch (error) {
        issues.push({ source: `homebrew/${fileName}`, message: messageOf(error) });
      }
    }

    this.#homebrew = packs;

    return issues;
  }

  public homebrewPacks(): ReadonlyArray<ContentPack> {
    return this.#homebrew;
  }

  /**
   * A registry over core-rules, the official packs in `ids` (in the index's order, so packs come after the packs they
   * build on) and every homebrew pack. Unknown ids are reported, not ignored.
   */
  public async registry(ids: Iterable<string>): Promise<{
    registry: ContentRegistry;
    timing: LoadTiming;
    issues: ReadonlyArray<ContentIssue>;
  }> {
    const index = await this.index();
    const wanted = new Set([CORE_RULES_PACK, ...ids]);
    const known = new Set(index.packs.map((pack) => pack.id));
    const issues: Array<ContentIssue> = [...wanted]
      .filter((id) => !known.has(id))
      .map((id) => ({ source: id, message: 'No content bundle for this pack' }));
    const ordered = index.packs.map((pack) => pack.id).filter((id) => wanted.has(id));
    const fetched = ordered.filter((id) => !this.#packs.has(id));

    const fetchStart = performance.now();
    const packs = await Promise.all(ordered.map(async (id) => this.pack(id)));
    const fetchMs = performance.now() - fetchStart;

    const registerStart = performance.now();
    const registry = new ContentRegistry();

    for (const pack of [...packs, ...this.#homebrew]) {
      try {
        registry.register(pack);
      } catch (error) {
        issues.push({ source: String(pack.id), message: messageOf(error) });
      }
    }

    return {
      registry,
      timing: { packs: ordered, fetched, fetchMs, registerMs: performance.now() - registerStart },
      issues,
    };
  }
}
