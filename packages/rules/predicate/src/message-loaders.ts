import en from './i18n/en.json';

type Messages = typeof en.predicate;

async function german(): Promise<Messages> {
  const { default: messages } = await import('./i18n/de.json');

  return messages.predicate;
}

async function french(): Promise<Messages> {
  const { default: messages } = await import('./i18n/fr.json');

  return messages.predicate;
}

/** How to fetch the `predicate` messages per locale; `de` and `fr` are their own chunks, fetched when the viewer reads them. */
export const predicateMessageLoaders = {
  en: async (): Promise<Messages> => en.predicate,
  de: german,
  fr: french,
};
