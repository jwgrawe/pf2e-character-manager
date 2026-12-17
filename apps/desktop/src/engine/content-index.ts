/**
 * The shape of the build-time content bundles (`scripts/bundle-content.ts`) and what the app enables by default.
 * Shared by the build script, the engine worker and the UI; no runtime dependencies.
 */

/** Bumped whenever the bundle layout changes, so stale bundles are rebuilt. */
export const BUNDLE_FORMAT = 1;

/** The pack holding the statistics, proficiency table and vocabulary every character needs; always loaded first. */
export const CORE_RULES_PACK = 'core-rules';

/** The books enabled in a new library: the Remaster core (requirements: the owner's campaign starts from these). */
export const DEFAULT_BOOKS: ReadonlyArray<string> = ['player-core', 'player-core-2', 'gm-core'];

/** One pack's bundle as `index.json` describes it. */
export interface PackBundleInfo {
  readonly id: string;
  readonly title: string;
  readonly publisher: string;
  /** The pack's content licence: `ORC`, `OGL`, `paizo-community-use` or `homebrew`. */
  readonly license: string;
  /** Whether the book is a Remaster book; absent for packs that are not books (core-rules). */
  readonly remaster?: boolean;
  readonly released?: string;
  readonly entries: number;
  readonly bytes: number;
  /** Entry count per content kind. */
  readonly kinds: Readonly<Record<string, number>>;
}

/** `public/content/index.json`. */
export interface BundleIndex {
  readonly format: number;
  readonly defaultBooks: ReadonlyArray<string>;
  /** In registration order: core-rules first, then the catalog's order. */
  readonly packs: ReadonlyArray<PackBundleInfo>;
}

/** `public/content/<pack>.json`: the pack manifest (encoded) and its validated entries. */
export interface PackBundle {
  readonly format: number;
  readonly file: unknown;
  readonly entries: ReadonlyArray<unknown>;
}
