import en from './i18n/en.json';

type Messages = typeof en.engine;

async function german(): Promise<Messages> {
  const { default: messages } = await import('./i18n/de.json');

  return messages.engine;
}

async function french(): Promise<Messages> {
  const { default: messages } = await import('./i18n/fr.json');

  return messages.engine;
}

/** How to fetch the `engine` messages per locale; `de` and `fr` are their own chunks, fetched when the viewer reads them. */
export const engineMessageLoaders = {
  en: async (): Promise<Messages> => en.engine,
  de: german,
  fr: french,
};
