import type { ChoiceValue } from '@pioneer/rules/rule-elements';
import { SlotKey } from '@pioneer/rules/sdk';
import * as z from 'zod';

import type { CharacterDocument } from './character-document';

/** A value written out as text, to tell whether two come to the same. */
const Digest = z.string().brand<'Digest'>();

type Digest = z.infer<typeof Digest>;

/** What a read made of every pick, written out: it holds for another set of picks that comes to the same text. */
interface Summary {
  readonly digest: (picks: ReadonlyArray<ChoiceValue>) => Digest;
  readonly result: Digest;
}

/** The picks a read consulted: the slots it asked for, with what they held, or every one when it walked them all. */
export interface ChoiceReads {
  readonly seen: Map<string, ChoiceValue | undefined>;
  readonly summaries: Array<Summary>;
  everything: boolean;
}

type Choices = CharacterDocument['build']['choices'];

type Held = Readonly<Record<string, ChoiceValue | undefined>>;

/** The picks and reads behind each watched proxy, so `pickMap` and `summarizedPicks` can unwrap it. */
const WATCHED = new WeakMap<Choices, { readonly choices: Choices; readonly reads: ChoiceReads }>();

function asHeld(choices: Choices): Held {
  return choices;
}

function markAll(reads: ChoiceReads): void {
  reads.everything = true;
}

/** A map of the picks that notes each slot it is asked about, and that it was walked whole. */
class TrackingPicks extends Map<SlotKey, ChoiceValue> {
  private readonly reads: ChoiceReads;

  public constructor(entries: Iterable<readonly [SlotKey, ChoiceValue]>, reads: ChoiceReads) {
    super(entries);
    this.reads = reads;
  }

  public noteSummary(summary: Summary): void {
    this.reads.summaries.push(summary);
  }

  public override get(key: SlotKey): ChoiceValue | undefined {
    const value = super.get(key);
    this.reads.seen.set(key, value);

    return value;
  }

  public override has(key: SlotKey): boolean {
    this.reads.seen.set(key, super.get(key));

    return super.has(key);
  }

  public override forEach(visit: (value: ChoiceValue, key: SlotKey, map: Map<SlotKey, ChoiceValue>) => void): void {
    markAll(this.reads);
    // oxlint-disable-next-line unicorn/no-array-for-each, unicorn/no-array-callback-reference -- Map's own method, which walks every pick
    super.forEach(visit);
  }

  public override entries(): MapIterator<[SlotKey, ChoiceValue]> {
    markAll(this.reads);

    return super.entries();
  }

  public override keys(): MapIterator<SlotKey> {
    markAll(this.reads);

    return super.keys();
  }

  public override values(): MapIterator<ChoiceValue> {
    markAll(this.reads);

    return super.values();
  }

  public override [Symbol.iterator](): MapIterator<[SlotKey, ChoiceValue]> {
    markAll(this.reads);

    return super[Symbol.iterator]();
  }

  // oxlint-disable-next-line pioneer/no-primitive-domain-types -- overrides Map's own size, a plain count
  public override get size(): number {
    markAll(this.reads);

    return super.size;
  }
}

/** A document whose picks are watched, and what is read of them. */
export interface TrackedChoices {
  readonly document: CharacterDocument;
  readonly reads: ChoiceReads;
}

/**
 * `document` with its picks watched: whatever reads them through it is noted in the returned `reads`, a read of the
 * whole set (listing the picks) included. Its other fields are the document's own.
 */
export function trackedChoices(document: CharacterDocument): TrackedChoices {
  const reads: ChoiceReads = { seen: new Map(), summaries: [], everything: false };
  const { choices } = document.build;

  const handler: ProxyHandler<Choices> = {
    get: (target, key): ChoiceValue | undefined => {
      const name = String(key);
      reads.seen.set(name, asHeld(target)[name]);

      return asHeld(target)[name];
    },
    has: (target, key): boolean => {
      const name = String(key);
      reads.seen.set(name, asHeld(target)[name]);

      return name in target;
    },
    getOwnPropertyDescriptor: (target, key): PropertyDescriptor | undefined => {
      const name = String(key);
      reads.seen.set(name, asHeld(target)[name]);

      return Reflect.getOwnPropertyDescriptor(target, key);
    },
    ownKeys: (target): Array<string | symbol> => {
      markAll(reads);

      return Reflect.ownKeys(target);
    },
  };

  const watched = new Proxy(choices, handler);
  WATCHED.set(watched, { choices, reads });

  return { document: { ...document, build: { ...document.build, choices: watched } }, reads };
}

/** The picks of `choices` as a map, one that notes what it is asked when `choices` are watched. */
export function pickMap(choices: Choices): Map<SlotKey, ChoiceValue> {
  const watched = WATCHED.get(choices);

  const entries = Object.entries(watched?.choices ?? choices).map(([key, value]): [SlotKey, ChoiceValue] => [
    SlotKey.parse(key),
    value,
  ]);

  return watched === undefined ? new Map(entries) : new TrackingPicks(entries, watched.reads);
}

function summaryOf<TResult>(summarize: (picks: ReadonlyArray<ChoiceValue>) => TResult, result: TResult): Summary {
  return {
    digest: (picks) => Digest.parse(JSON.stringify(summarize(picks))),
    result: Digest.parse(JSON.stringify(result)),
  };
}

/** What `summarize` makes of every pick in `picks`, noted as `summarizedPicks` notes it when the picks are watched. */
export function summarizedValues<TResult>(
  picks: ReadonlyMap<SlotKey, ChoiceValue>,
  summarize: (values: ReadonlyArray<ChoiceValue>) => TResult,
): TResult {
  if (!(picks instanceof TrackingPicks)) {
    return summarize([...picks.values()]);
  }

  const result = summarize([...Map.prototype.values.call(picks)]);
  picks.noteSummary(summaryOf(summarize, result));

  return result;
}

/**
 * What `summarize` makes of every pick in `choices`. When `choices` are watched, the read holds for another set of picks
 * that summarizes the same, so a pick that changes nothing the summary shows keeps it.
 */
export function summarizedPicks<TResult>(
  choices: Choices,
  summarize: (picks: ReadonlyArray<ChoiceValue>) => TResult,
): TResult {
  const watched = WATCHED.get(choices);
  const result = summarize(Object.values(watched?.choices ?? choices));
  watched?.reads.summaries.push(summaryOf(summarize, result));

  return result;
}

type Fields = CharacterDocument | CharacterDocument['build'];

function otherFields(fields: Fields): Array<[string, string]> {
  return Object.entries(fields)
    .filter(([key]) => key !== 'build' && key !== 'choices')
    .map(([key, value]) => [key, JSON.stringify(value)]);
}

function sameFields(before: Fields, now: Fields): boolean {
  const left = otherFields(before);
  const right = new Map(otherFields(now));

  return left.length === right.size && left.every(([key, value]) => right.get(key) === value);
}

/** Whether `now` holds, outside its picks, what `before` did, and, for the picks `reads` consulted, the same ones. */
export function readsHold(reads: ChoiceReads, before: CharacterDocument, now: CharacterDocument): boolean {
  if (reads.everything || !sameFields(before, now) || !sameFields(before.build, now.build)) {
    return false;
  }

  const current = asHeld(now.build.choices);
  const picks = Object.values(now.build.choices);

  return (
    [...reads.seen].every(([key, value]) => Object.is(current[key], value)) &&
    reads.summaries.every(({ digest, result }) => digest(picks) === result)
  );
}
