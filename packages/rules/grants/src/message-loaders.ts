import en from './i18n/en.json';

type Messages = typeof en.grants;

async function german(): Promise<Messages> {
  const { default: messages } = await import('./i18n/de.json');

  return messages.grants;
}

async function french(): Promise<Messages> {
  const { default: messages } = await import('./i18n/fr.json');

  return messages.grants;
}

/** How to fetch the `grants` messages per locale; `de` and `fr` are their own chunks, fetched when the viewer reads them. */
export const grantsMessageLoaders = {
  en: async (): Promise<Messages> => en.grants,
  de: german,
  fr: french,
};
